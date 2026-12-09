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

/**
 * The live check the form should run now, or null: no center to check in (multi-center create before
 * one is picked), nothing typed, or an edit whose guarded fields (names, birth date, sex, phones) are
 * the stored ones. `sessionHasCenter` false (no active center, or the top bar on «Ambos») → the request
 * names the form's center in `centerIds`.
 */
export function liveCheckRequest(o: {
  form: FormState
  initial?: FormState
  patientId?: string
  tenant: string | null | undefined
  sessionHasCenter: boolean
}): { input: DuplicateCheckInput; key: string } | null {
  if (!o.tenant) return null
  const bare = duplicateCheckInput(o.form)
  if (!bare) return null
  if (o.patientId && o.initial) {
    const before = duplicateCheckInput(o.initial)
    if (before && duplicateCheckKey(before, null) === duplicateCheckKey(bare, null))
      return null
  }
  const input = duplicateCheckInput(
    o.form,
    o.patientId,
    o.sessionHasCenter ? undefined : [o.tenant]
  )!
  return { input, key: duplicateCheckKey(input, o.tenant) }
}

/** What a 409 panel is about: changing a name or a phone makes it stale. */
export function guardIdentity(form: FormState): string {
  return JSON.stringify(
    [form.nombres, form.apellidos, form.telefono, form.whatsapp].map((s) =>
      s.trim()
    )
  )
}

/** The phone that matched, as «…1234» (the BE only ever sends the last four digits). */
export function phoneTail(last4: string | null): string | null {
  return last4 ? `…${last4}` : null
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

export type GuardBlock = "refused" | "needsLink" | null

/**
 * Why the save button is held after a 409: a refused duplicate (the person must change the name or
 * use the existing patient) or a family link still to choose. A possible duplicate never blocks: its
 * own button re-sends.
 */
export function guardBlock(
  conflict: DuplicateConflict | null,
  links: GuardLink[]
): GuardBlock {
  if (conflict?.code === "refused") return "refused"
  if (
    conflict?.code === "needs-link" &&
    missingRelations(conflict.matches, links).length
  )
    return "needsLink"
  return null
}

/** The relations a picker offers: active ones, in the catalogue's `sortOrder`. */
export function activeRelations(types: RelationType[]): RelationType[] {
  return types
    .filter((r) => r.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
}
