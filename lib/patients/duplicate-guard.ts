// Pure logic of the patient duplicate guard (docs/specs/patient-duplicate-guard-handoff-fe.md): reading
// the 409, building the live-check input from the form, and the answers the person gives. No React.

import { ApiError } from "../api/types.ts"
import type {
  DuplicateCheckInput,
  DuplicateMatch,
} from "../api/patient-duplicates.ts"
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
 * The form has no home/office phone fields, so those are never sent.
 */
export function duplicateCheckInput(
  form: FormState,
  patientId?: string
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
  return hasName || hasPhone ? out : null
}

/** Stable key of one check (input + center) for the debounce and the stale-answer guard. */
export function duplicateCheckKey(
  input: DuplicateCheckInput,
  tenant: string | null | undefined
): string {
  const entries = Object.entries(input).sort(([a], [b]) => (a < b ? -1 : 1))
  return JSON.stringify([tenant ?? null, entries])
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
