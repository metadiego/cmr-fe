// A patient's phone list in the form (cmr-be docs/specs/callcenter-redesign.md §1, handoff
// docs/specs/callcenter-redesign-handoff-be.md § PR 1): any number of numbers, exactly one primary
// (reminders, SMS, shown first), an optional label and a WhatsApp flag each. The backend stores
// E.164 and cleans whatever format is sent; this is only the form's working state. Pure, no React.

import { ApiError } from "../api/types.ts"

export const PHONE_LABELS = ["mobile", "home", "work", "other"] as const
export type PhoneLabel = (typeof PHONE_LABELS)[number]

/** A stored phone as the patient read returns it (`phones`, primary first). */
export interface PatientPhone {
  id?: string
  number: string
  label: PhoneLabel | null
  whatsapp: boolean
  primary: boolean
}

/** One row of the form. */
export interface PhoneRow {
  key: string
  /** A North American number as its 10 digits (the masked input); a foreign one as written. */
  number: string
  label: PhoneLabel | null
  whatsapp: boolean
  primary: boolean
  /** Edited with the North American mask; false for a stored foreign number, kept as written. */
  national: boolean
}

/** What a save sends in `phones`. */
export interface PhonePayload {
  number: string
  label: PhoneLabel | null
  whatsapp: boolean
  primary: boolean
}

let seq = 0
const nextKey = () => `phone-${++seq}`

const NANP_E164 = /^\+1(\d{10})$/

const blankRow = (primary: boolean): PhoneRow => ({
  key: nextKey(),
  number: "",
  label: null,
  whatsapp: false,
  primary,
  national: true,
})

/** The form rows of a stored list; no phones = one empty primary row to type in. */
export function rowsFromPhones(phones: readonly PatientPhone[] | null | undefined): PhoneRow[] {
  if (!phones?.length) return [blankRow(true)]
  return phones.map((p) => {
    const nanp = NANP_E164.exec(p.number)
    return {
      key: nextKey(),
      number: nanp ? nanp[1] : p.number,
      label: p.label ?? null,
      whatsapp: !!p.whatsapp,
      primary: !!p.primary,
      national: !!nanp,
    }
  })
}

export function addRow(rows: readonly PhoneRow[]): PhoneRow[] {
  return [...rows, blankRow(!rows.some((r) => r.primary))]
}

/** Removing the primary makes the first remaining row primary; the last row leaves an empty one. */
export function removeRow(rows: readonly PhoneRow[], key: string): PhoneRow[] {
  const gone = rows.find((r) => r.key === key)
  const rest = rows.filter((r) => r.key !== key)
  if (!rest.length) return [blankRow(true)]
  if (gone?.primary) return rest.map((r, i) => ({ ...r, primary: i === 0 }))
  return rest
}

export function markPrimary(rows: readonly PhoneRow[], key: string): PhoneRow[] {
  return rows.map((r) => ({ ...r, primary: r.key === key }))
}

export function updateRow(
  rows: readonly PhoneRow[],
  key: string,
  patch: Partial<Omit<PhoneRow, "key" | "primary" | "national">>
): PhoneRow[] {
  return rows.map((r) => (r.key === key ? { ...r, ...patch } : r))
}

const filled = (rows: readonly PhoneRow[]) => rows.filter((r) => r.number.trim())

/** The list a save sends: blank rows left out, numbers as typed (the backend cleans them). */
export function phonesPayload(rows: readonly PhoneRow[]): PhonePayload[] {
  return filled(rows).map((r) => ({
    number: r.number.trim(),
    label: r.label,
    whatsapp: r.whatsapp,
    primary: r.primary,
  }))
}

/** The typed numbers (the duplicate check reads only these). */
export function phoneNumbers(rows: readonly PhoneRow[]): string[] {
  return filled(rows).map((r) => r.number.trim())
}

/** At least one number: what a center's required `phones` asks for. */
export function hasPhone(rows: readonly PhoneRow[]): boolean {
  return filled(rows).length > 0
}

/** North American rows with some digits but not ten (typed, not a phone yet). */
export function incompleteRows(rows: readonly PhoneRow[]): string[] {
  return rows.filter((r) => r.national && r.number.length > 0 && r.number.length !== 10).map((r) => r.key)
}

/** The row a backend `PATIENT_PHONE_INVALID` points at: its `details.index` counts the rows sent. */
export function rowKeyAtPayloadIndex(rows: readonly PhoneRow[], index: number): string | null {
  return filled(rows)[index]?.key ?? null
}

/** A stored number for display: `+17875551234` → `(787) 555-1234`; anything else as stored. */
export function formatPhone(number: string | null | undefined): string | null {
  if (!number) return null
  const nanp = NANP_E164.exec(number)
  if (!nanp) return number
  const d = nanp[1]
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

/** The refused row (`refused`) after an edit: still marked unless its number changed or it was removed. */
export function stillRefused(
  before: readonly PhoneRow[],
  after: readonly PhoneRow[],
  refused: string | null
): string | null {
  if (!refused) return null
  const was = before.find((r) => r.key === refused)
  const now = after.find((r) => r.key === refused)
  return was && now && was.number === now.number ? refused : null
}

/** The entry a save's `PATIENT_PHONE_INVALID` names (`index`, counting the rows sent), else null. */
export function refusedPhoneIndex(err: unknown): number | null {
  if (!(err instanceof ApiError) || err.code !== "PATIENT_PHONE_INVALID") return null
  return typeof err.data?.index === "number" ? err.data.index : null
}

/**
 * How the patient record names one stored phone: its type (or plain «phone»), then «primary» and
 * «WhatsApp» when they apply. `t` is the `patients.form` translator.
 */
export function phoneCaption(p: PatientPhone, t: (key: string) => string): string {
  return [p.label ? t(`phoneList.labels.${p.label}`) : t("phone"), p.primary && t("phoneList.primary"), p.whatsapp && t("whatsapp")]
    .filter(Boolean)
    .join(" · ")
}
