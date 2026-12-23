// Pure logic of the patient duplicate guard (docs/specs/patient-duplicate-guard-handoff-fe.md): reading
// the 409, building the live-check input from the form, and the answers the person gives. No React.

import { ApiError } from "../api/types.ts"
import type {
  DuplicateCheckInput,
  DuplicateMatch,
} from "../api/patient-duplicates.ts"
import type { RelationType } from "../api/patient-family.ts"
import type { FormState } from "../../components/clientes/paciente-form-model.ts"
import { phoneNumbers, phonesPayload } from "./phone-list.ts"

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
 * `phones` is the same list a save sends (blank rows left out): sent, it replaces the stored list for
 * the check. On an edit it is always sent, empty included, because the save sends it too; on a create
 * an empty list is left out. `centerIds` is added only when non-empty (the session has no active
 * center: the check names the form's one center).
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
  }
  const phones = phonesPayload(form.phones)
  if (phones.length || patientId) input.phones = phones
  const out = Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined)
  ) as DuplicateCheckInput
  const hasName = !!(out.firstName || out.lastName)
  const hasPhone = phones.length > 0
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
  new Set(phoneNumbers(f.phones).map(phoneDigits).filter(Boolean))

/**
 * Whether an edit changes what the BE guard reads on save (`changesGuardedFields`): a name, or the
 * set of usable phone digits (whichever row holds them). Birth date and sex alone never run the guard
 * on an edit.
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
 * birth date and sex, which the rules' vetoes use). Changing any of them makes the step stale and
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
    // The phones as the BE compares them: one set of usable digits, whatever the formatting or field.
    [...phoneSet(form)].sort(),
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
 * What a match row offers: «Abrir ficha» unless masked; «Usar este paciente» only for a refused match
 * (the same patient) of this center (one of another center is moved or seen from there, be#803);
 * the other-center help on every match of another center.
 */
export function matchActions(m: DuplicateMatch): {
  open: boolean
  use: boolean
  otherCenterHelp: boolean
} {
  return {
    open: !isMaskedMatch(m),
    use: matchNeed(m) === "refused" && !m.otherCenter,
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

/** A written reason why the new patient is someone else (cmr-be `duplicateReasons`). */
export interface GuardReason {
  relatedPatientId: string
  reason: string
}

/** Length the BE accepts for a reason, after trimming (cmr-be DuplicateReasonInputDto). */
export const REASON_MIN = 5
export const REASON_MAX = 500

export function reasonValid(text: string | undefined): boolean {
  const n = (text ?? "").trim().length
  return n >= REASON_MIN && n <= REASON_MAX
}

/**
 * What a match needs before the patient can be saved (owner, 9-dec-2026 night; every match blocks):
 * refused = nothing clears it (it is the same patient); link = only a family link clears it;
 * linkOrReason = a family link or a written reason.
 */
export type MatchNeed = "refused" | "link" | "linkOrReason"

export function matchNeed(m: DuplicateMatch): MatchNeed {
  if (m.rule === "needs-family-link") return "link"
  if (m.rule === "warn-phone") return "linkOrReason"
  return "refused"
}

/**
 * Step 1 of a match that can be cleared (owner, 9-dec-2026 night: «step by step, fool-proof»): who the
 * new patient is. same = the existing patient (never saved); family = a relative (step 2: the relation);
 * other = someone else, only for a same-phone match (step 2: the written reason).
 */
export type MatchChoice = "same" | "family" | "other"

/** The step-1 options a match offers, in screen order; none for a refused match. */
export function matchChoices(m: DuplicateMatch): MatchChoice[] {
  const need = matchNeed(m)
  if (need === "link") return ["same", "family"]
  if (need === "linkOrReason") return ["same", "family", "other"]
  return []
}

/** The answers the person gave: step-1 choices and reasons (by patient id), family links (per identity). */
export interface GuardAnswers {
  links: GuardLink[]
  /** Typed text per matched patient id (may be too short: see `reasonValid`). */
  reasons: Record<string, string>
  choices: Record<string, MatchChoice>
}

const linkedTo = (a: GuardAnswers, id: string) =>
  a.links.some((l) => l.relatedPatientId === id)

/** True once this match no longer blocks: its step 1 is answered and its step 2 is complete. */
export function matchResolved(m: DuplicateMatch, a: GuardAnswers): boolean {
  const choice = a.choices[m.id]
  if (!choice || !matchChoices(m).includes(choice)) return false
  if (choice === "family") return linkedTo(a, m.id)
  if (choice === "other") return reasonValid(a.reasons[m.id])
  return false
}

/** The matches on screen: the save's 409 when there is one for this input, else the live check. */
export function shownMatches(
  conflict: DuplicateConflict | null,
  live: { matches: DuplicateMatch[]; total: number } | null
): { matches: DuplicateMatch[]; total: number } | null {
  if (conflict) return { matches: conflict.matches, total: conflict.total }
  return live && live.matches.length ? live : null
}

/**
 * The two body fields of POST/PUT /patients. A link is sent only where step 1 says «familiar», a reason
 * only where it says «otra persona» (trimmed, valid, for a match on screen): switching the choice never
 * sends the other answer. Empty arrays are left out. Nothing is ever sent as `acknowledgedPatientIds`:
 * since 9-dec-2026 evening it clears nothing.
 */
export function guardPayload(
  answers: GuardAnswers,
  matches: DuplicateMatch[]
): { familyLinks?: GuardLink[]; duplicateReasons?: GuardReason[] } {
  const choice = (id: string) => answers.choices[id]
  const links = answers.links.filter((l) => choice(l.relatedPatientId) === "family")
  const reasons = matches
    .filter(
      (m) =>
        choice(m.id) === "other" &&
        matchChoices(m).includes("other") &&
        reasonValid(answers.reasons[m.id])
    )
    .map((m) => ({ relatedPatientId: m.id, reason: answers.reasons[m.id].trim() }))
  return {
    ...(links.length ? { familyLinks: links } : {}),
    ...(reasons.length ? { duplicateReasons: reasons } : {}),
  }
}

export type GuardBlock = "refused" | "needsChoice" | "needsLink" | "needsReason" | null

/** The guard's block, or `elsewhere` when only a same-person match in another center holds the save. On an
 *  edit, the patient's own chart there (`allowsEdit`) holds nothing: it is only shown. */
export function saveBlock(local: GuardBlock, elsewhere: DuplicateMatch[]): GuardBlock | "elsewhere" {
  return local ?? (elsewhere.some((m) => !m.allowsEdit) ? "elsewhere" : null)
}

/**
 * Why the footer Save is held (each comes with its reason on screen), strictest first: a match that is
 * the same patient (by rule, or by the person's own step-1 answer), a step 1 not answered, a relation
 * not chosen, a reason not written. Only what is beyond the 10 shown is left to the BE.
 */
export function guardBlock(
  matches: DuplicateMatch[],
  answers: GuardAnswers
): GuardBlock {
  const open = matches.filter((m) => !matchResolved(m, answers))
  const choice = (m: DuplicateMatch) => answers.choices[m.id]
  if (open.some((m) => matchNeed(m) === "refused" || choice(m) === "same"))
    return "refused"
  if (open.some((m) => !choice(m))) return "needsChoice"
  if (open.some((m) => choice(m) === "family")) return "needsLink"
  if (open.length) return "needsReason"
  return null
}

/**
 * The problem and the way out of one match, as `patients.duplicate.advice.*` keys (owner, 9-dec-2026
 * night: say why it is refused and what to do). Same name + same phone is the same patient unless both
 * birth dates are known and differ (then the BE asks for a family link): with no birth date typed, the
 * way out is to type it; with one typed, it is the same patient. Owner, 9-dec-2026 night: the texts
 * never suggest a way to get past the guard by changing data (a JR/SR suffix, a second name, «fix» a
 * phone or another patient's date): staff would start doing it everywhere.
 */
export function matchAdvice(
  m: DuplicateMatch,
  form: Pick<FormState, "fechaNacimiento">
): { problem: string; solution: string | null } {
  switch (m.rule) {
    case "same-person":
      return {
        problem: "samePersonProblem",
        solution: form.fechaNacimiento.trim()
          ? "samePersonSolutionDated"
          : "samePersonSolutionAddDate",
      }
    case "same-name-and-birth-date":
      return { problem: "sameNameDateProblem", solution: "sameNameDateSolution" }
    case "needs-family-link":
      // A match that can be cleared: the step-by-step question is the instruction (no second text).
      return { problem: "familyProblem", solution: null }
    case "warn-phone":
      return { problem: "phoneProblem", solution: null }
  }
}

/**
 * The guard's state. The shown 409 and the chosen links are tied to the `guardIdentity` (names +
 * phones + birth date + sex + center) they were answered for: the BE adds every link it is sent, so a
 * link chosen for one name must not ride on a save of another. Step-1 choices and reasons are kept by
 * patient id (typing a birth date must not erase a paragraph); only those for matches on screen count.
 * The form resets this on every open and on another patient.
 */
export interface GuardState {
  shown: { identity: string; conflict: DuplicateConflict } | null
  links: { identity: string; links: GuardLink[] }
  reasons: Record<string, string>
  choices: Record<string, MatchChoice>
}

export const GUARD_EMPTY: GuardState = {
  shown: null,
  links: { identity: "", links: [] },
  reasons: {},
  choices: {},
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
  | { type: "reason"; relatedPatientId: string; reason: string }
  | { type: "choose"; relatedPatientId: string; choice: MatchChoice }
  | { type: "reset" }

/** What the form shows and sends for the current names and phones. */
export function guardView(
  s: GuardState,
  identity: string
): { conflict: DuplicateConflict | null; answers: GuardAnswers } {
  return {
    conflict: s.shown?.identity === identity ? s.shown.conflict : null,
    answers: {
      links: s.links.identity === identity ? s.links.links : [],
      reasons: s.reasons,
      choices: s.choices,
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
      const current = guardView(s, a.identity).answers.links
      // A later relation for the same patient replaces the earlier one, in place.
      const link = { relatedPatientId: a.relatedPatientId, relationTypeId: a.relationTypeId }
      const links = current.some((l) => l.relatedPatientId === a.relatedPatientId)
        ? current.map((l) => (l.relatedPatientId === a.relatedPatientId ? link : l))
        : [...current, link]
      return { ...s, links: { identity: a.identity, links } }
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
    case "reason":
      return { ...s, reasons: { ...s.reasons, [a.relatedPatientId]: a.reason } }
    case "choose":
      return { ...s, choices: { ...s.choices, [a.relatedPatientId]: a.choice } }
  }
}

/** The relations a picker offers: active ones, in the catalogue's `sortOrder`. */
export function activeRelations(types: RelationType[]): RelationType[] {
  return types
    .filter((r) => r.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
}

/**
 * The SAME person in another center (a refused match with `otherCenter`) is shown as a one-line notice
 * with «Traer de {center}», and it blocks the save (owner, 22-dic-2026 12:29, cmr-be #950 reverted #948):
 * the way out is to bring the record here, never a second one. On an EDIT there is nothing to bring (the
 * record is already here): the notice has no button. Every other match — this center's, or a
 * relative / shared phone elsewhere — goes through the guard and its steps as before. `total` of the
 * local part drops the ones moved out, never below what is listed.
 */
export function splitByCenter(
  shown: { matches: DuplicateMatch[]; total: number } | null
): { local: { matches: DuplicateMatch[]; total: number } | null; elsewhere: DuplicateMatch[] } {
  if (!shown) return { local: null, elsewhere: [] }
  const away = (m: DuplicateMatch) => m.otherCenter && matchNeed(m) === "refused"
  const elsewhere = shown.matches.filter(away)
  const matches = shown.matches.filter((m) => !away(m))
  const local = matches.length ? { matches, total: Math.max(matches.length, shown.total - elsewhere.length) } : null
  return { local, elsewhere }
}

/** The values of the other-center line: «Ya tiene ficha en {center} · tel. {phone}{record}». */
export function elsewhereLine(m: DuplicateMatch, fallbackCenter: string): { center: string; phone: string; record: string } {
  return {
    center: m.centerName || fallbackCenter,
    phone: phoneTail(m.phoneLast4) ?? "—",
    record: m.medicalRecordNumber ?? "",
  }
}
