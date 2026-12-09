// Pure logic of the patient duplicate guard (docs/specs/patient-duplicate-guard-handoff-fe.md): reading
// the 409, building the live-check input from the form, and the answers the person gives. No React.

import { ApiError } from "../api/types.ts"
import type {
  DuplicateCheckInput,
  DuplicateMatch,
} from "../api/patient-duplicates.ts"
import type { RelationType } from "../api/patient-family.ts"
import type { FormState } from "../../components/clientes/paciente-form-model.ts"

const CODES = {
  PATIENT_DUPLICATE: "refused",
  PATIENT_NEEDS_FAMILY_LINK: "needs-link",
  PATIENT_POSSIBLE_DUPLICATE: "possible",
} as const

export type DuplicateConflictKind = (typeof CODES)[keyof typeof CODES]

export interface DuplicateConflict {
  code: DuplicateConflictKind
  matches: DuplicateMatch[]
  total: number
}

/** The guard's 409 (create or edit), or null for any other error. `total` = every unresolved match. */
export function duplicateConflict(err: unknown): DuplicateConflict | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null
  const code = CODES[err.code as keyof typeof CODES]
  const matches = err.data?.matches
  if (!code || !Array.isArray(matches)) return null
  const total = err.data?.total
  return {
    code,
    matches: matches as DuplicateMatch[],
    total: typeof total === "number" ? total : matches.length,
  }
}

const clean = (s: string) => s.trim() || undefined

/**
 * What the live check sends, or null when there is nothing to check (no name at all and no phone).
 * The form has no home/office phone fields, so those are never sent. `centerIds` is added only when
 * non-empty (the session has no active center: the check names the form's one center).
 */
export function duplicateCheckInput(
  form: FormState,
  patientId?: string,
  centerIds?: string[]
): DuplicateCheckInput | null {
  const input: DuplicateCheckInput = {
    patientId,
    firstName: clean(form.nombres),
    lastName: clean(form.apellidos),
    dateOfBirth: clean(form.fechaNacimiento),
    sex: form.sexo || undefined,
    phone: clean(form.telefono),
    whatsapp: clean(form.whatsapp),
  }
  const out = Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined)
  ) as DuplicateCheckInput
  const hasName = !!(out.firstName || out.lastName)
  const hasPhone = !!(out.phone || out.whatsapp)
  if (!hasName && !hasPhone) return null
  return centerIds?.length ? { ...out, centerIds } : out
}

/** Stable key of one check (input + center) for the debounce and the stale-answer guard. */
export function duplicateCheckKey(
  input: DuplicateCheckInput,
  tenant: string | null | undefined
): string {
  const entries = Object.entries(input)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
  return JSON.stringify([tenant ?? null, entries])
}

// Mirrors of the BE's comparisons (cmr-be duplicate-guard/guarded-save.ts `nameValue`,
// duplicate-rules.ts `phoneDigitsSet`): a name trimmed with inner spaces collapsed; a phone as its last
// 10 digits, dropped when shorter than 7 or one repeated digit (filler).
const nameValue = (v: string) => v.trim().replace(/\s+/g, " ")
const phoneDigits = (v: string) => {
  const d = v.replace(/\D/g, "").slice(-10)
  return d.length < 7 || /^(\d)\1*$/.test(d) ? "" : d
}
const phoneSet = (f: FormState) =>
  new Set([f.telefono, f.whatsapp].map(phoneDigits).filter(Boolean))

/**
 * Whether an edit changes what the BE guard reads on save (`changesGuardedFields`): a name, or the
 * set of usable phone digits. Birth date and sex alone never run the guard on an edit. The form has no
 * home/office phone fields; the BE adds the stored ones to both sides, so leaving them out here can at
 * worst run one extra (advisory) check, never skip one the save would make.
 */
export function guardedFieldsChanged(
  initial: FormState,
  form: FormState
): boolean {
  if (
    nameValue(initial.nombres) !== nameValue(form.nombres) ||
    nameValue(initial.apellidos) !== nameValue(form.apellidos)
  )
    return true
  const before = phoneSet(initial)
  const after = phoneSet(form)
  return before.size !== after.size || [...after].some((d) => !before.has(d))
}

/**
 * The live check the form should run now, or null: no center to check in (multi-center create before
 * one is picked), nothing typed, or an edit that changes no name and no phone (the BE does not guard
 * that save either). `sessionHasCenter` false (no active center, or the top bar on «Ambos») → the
 * request names the form's center in `centerIds`.
 */
export function liveCheckRequest(o: {
  form: FormState
  initial?: FormState
  patientId?: string
  tenant: string | null | undefined
  sessionHasCenter: boolean
}): { input: DuplicateCheckInput; key: string } | null {
  if (!o.tenant) return null
  if (!duplicateCheckInput(o.form)) return null
  if (o.patientId && o.initial && !guardedFieldsChanged(o.initial, o.form))
    return null
  const input = duplicateCheckInput(
    o.form,
    o.patientId,
    o.sessionHasCenter ? undefined : [o.tenant]
  )!
  return { input, key: duplicateCheckKey(input, o.tenant) }
}

/**
 * What a 409 step is about: the center it was checked in and what the guard reads (names, phones, and
 * birth date and sex, which the warn-name vetoes use). Changing any of them makes the step stale and
 * drops the links chosen in it. Same in create and edit: an edit's 409 only exists once a name or a
 * phone changed, and from then on the BE judges it with the birth date and sex too.
 */
export function guardIdentity(
  form: FormState,
  tenant?: string | null
): string {
  return JSON.stringify([
    tenant ?? null,
    nameValue(form.nombres),
    nameValue(form.apellidos),
    form.telefono.trim(),
    form.whatsapp.trim(),
    form.fechaNacimiento,
    form.sexo,
  ])
}

/** The phone that matched, as «…1234» (the BE only ever sends the last four digits). */
export function phoneTail(last4: string | null): string | null {
  return last4 ? `…${last4}` : null
}

/** A translator scoped to `patients.duplicate` (next-intl's `t`, or a fake in tests). */
export type GuardTranslate = (
  key: string,
  values?: Record<string, string>
) => string

/**
 * A match the user may not see (another center they cannot read): the BE nulls its name, record and
 * birth date. Only a match of another center can be masked.
 */
export function isMaskedMatch(m: DuplicateMatch): boolean {
  return m.otherCenter && !m.firstName && !m.lastName
}

/** The center a match of another center lives in («otro centro» when the BE sends no name), else null. */
export function matchCenter(
  m: DuplicateMatch,
  t: GuardTranslate
): string | null {
  if (!m.otherCenter) return null
  return m.centerName || t("anotherCenter")
}

/**
 * How a match is named on screen: its name as stored (no re-casing), or, masked, «Paciente de {center}
 * · …1234» (the phone part only when the BE sent it). "" when a readable match has no name at all.
 */
export function matchTitle(m: DuplicateMatch, t: GuardTranslate): string {
  if (!isMaskedMatch(m))
    return [m.firstName, m.lastName].filter(Boolean).join(" ")
  const who = t("maskedPatient", { center: matchCenter(m, t)! })
  const phone = phoneTail(m.phoneLast4)
  return phone ? `${who} · ${phone}` : who
}

/**
 * What a match row offers: «Abrir ficha» unless masked; «Usar este paciente» only in the refused step
 * and only for a patient of this center (one of another center is moved or seen from there, be#803);
 * the other-center help on every match of another center.
 */
export function matchActions(
  m: DuplicateMatch,
  code: DuplicateConflictKind | null
): { open: boolean; use: boolean; otherCenterHelp: boolean } {
  return {
    open: !isMaskedMatch(m),
    use: code === "refused" && !m.otherCenter,
    otherCenterHelp: m.otherCenter,
  }
}

/** «y N más»: matches the BE counted but did not send. */
export function moreCount(total: number, shown: number): number {
  return Math.max(0, total - shown)
}

export interface GuardLink {
  relatedPatientId: string
  relationTypeId: string
}

export interface GuardAnswers {
  acknowledged: string[]
  links: GuardLink[]
}

/** Union of two answer sets; a later link for the same patient replaces the earlier one. */
export function mergeAnswers(
  prev: GuardAnswers,
  next: GuardAnswers
): GuardAnswers {
  const links = new Map<string, GuardLink>()
  for (const l of [...prev.links, ...next.links])
    links.set(l.relatedPatientId, l)
  return {
    acknowledged: [...new Set([...prev.acknowledged, ...next.acknowledged])],
    links: [...links.values()],
  }
}

/** The two body fields of POST/PUT /patients; empty arrays are left out. */
export function guardPayload(answers: GuardAnswers): {
  acknowledgedPatientIds?: string[]
  familyLinks?: GuardLink[]
} {
  return {
    ...(answers.acknowledged.length
      ? { acknowledgedPatientIds: answers.acknowledged }
      : {}),
    ...(answers.links.length ? { familyLinks: answers.links } : {}),
  }
}

/** The needs-family-link matches the person has not linked yet. */
export function missingRelations(
  matches: DuplicateMatch[],
  links: GuardLink[]
): DuplicateMatch[] {
  const linked = new Set(links.map((l) => l.relatedPatientId))
  return matches.filter(
    (m) => m.rule === "needs-family-link" && !linked.has(m.id)
  )
}

/** «Es otra persona, guardar»: every shown match is confirmed as someone else. */
export function acknowledgeAll(matches: DuplicateMatch[]): GuardAnswers {
  return { acknowledged: matches.map((m) => m.id), links: [] }
}

export type GuardBlock = "refused" | "needsLink" | "possible" | null

/**
 * Why the footer Save is held after a 409 (each comes with its reason on screen): a refused duplicate
 * (change the name or use the existing patient), a family link still to choose, or a possible
 * duplicate (the same data can only get the same 409: «Es otra persona, guardar» is the way on).
 */
export function guardBlock(
  conflict: DuplicateConflict | null,
  links: GuardLink[]
): GuardBlock {
  if (conflict?.code === "refused") return "refused"
  if (conflict?.code === "possible") return "possible"
  if (
    conflict?.code === "needs-link" &&
    missingRelations(conflict.matches, links).length
  )
    return "needsLink"
  return null
}

/**
 * The 409 steps' state. The shown 409 and the chosen links are tied to the `guardIdentity` (names +
 * phones) they were answered for: the BE adds every link it is sent, so a link chosen for one name
 * must not ride on a save of another. Acknowledgements accumulate and stay (the BE keeps honouring
 * them). The form resets this on every open and on another patient.
 */
export interface GuardState {
  shown: { identity: string; conflict: DuplicateConflict } | null
  acknowledged: string[]
  links: { identity: string; links: GuardLink[] }
}

export const GUARD_EMPTY: GuardState = {
  shown: null,
  acknowledged: [],
  links: { identity: "", links: [] },
}

export type GuardAction =
  | { type: "conflict"; conflict: DuplicateConflict; identity: string }
  | {
      type: "link"
      relatedPatientId: string
      relationTypeId: string
      identity: string
    }
  | { type: "unlink"; relatedPatientId: string; identity: string }
  | { type: "acknowledgeShown"; identity: string }
  | { type: "reset" }

/** What the form shows and sends for the current names and phones. */
export function guardView(
  s: GuardState,
  identity: string
): { conflict: DuplicateConflict | null; answers: GuardAnswers } {
  return {
    conflict: s.shown?.identity === identity ? s.shown.conflict : null,
    answers: {
      acknowledged: s.acknowledged,
      links: s.links.identity === identity ? s.links.links : [],
    },
  }
}

export function guardReducer(s: GuardState, a: GuardAction): GuardState {
  switch (a.type) {
    case "reset":
      return GUARD_EMPTY
    case "conflict":
      return { ...s, shown: { identity: a.identity, conflict: a.conflict } }
    case "link": {
      const { answers } = guardView(s, a.identity)
      const next = mergeAnswers(answers, {
        acknowledged: [],
        links: [
          {
            relatedPatientId: a.relatedPatientId,
            relationTypeId: a.relationTypeId,
          },
        ],
      })
      return { ...s, links: { identity: a.identity, links: next.links } }
    }
    case "unlink": {
      const current = guardView(s, a.identity).answers.links
      if (!current.some((l) => l.relatedPatientId === a.relatedPatientId))
        return s
      return {
        ...s,
        links: {
          identity: a.identity,
          links: current.filter((l) => l.relatedPatientId !== a.relatedPatientId),
        },
      }
    }
    case "acknowledgeShown": {
      const { conflict, answers } = guardView(s, a.identity)
      if (!conflict) return s
      return {
        ...s,
        acknowledged: mergeAnswers(answers, acknowledgeAll(conflict.matches))
          .acknowledged,
      }
    }
  }
}

/** The relations a picker offers: active ones, in the catalogue's `sortOrder`. */
export function activeRelations(types: RelationType[]): RelationType[] {
  return types
    .filter((r) => r.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
}
