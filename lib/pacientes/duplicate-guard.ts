// Pure side of the patient duplicate guard (cmr-be #857): which of the three 409s a save got, what the
// live check should send, and how a match reads. Tested in duplicate-guard.test.ts.
import type { DuplicateMatch } from "../api/patient-duplicates.ts";

export type DuplicateConflict =
  | { kind: "refused"; labelKey: string; matches: DuplicateMatch[]; total: number }
  | { kind: "possible"; labelKey: string; matches: DuplicateMatch[]; total: number }
  | { kind: "family"; labelKey: string; matches: DuplicateMatch[]; total: number };

const KIND: Record<string, DuplicateConflict["kind"]> = {
  PATIENT_DUPLICATE: "refused",
  PATIENT_POSSIBLE_DUPLICATE: "possible",
  PATIENT_NEEDS_FAMILY_LINK: "family",
};
const DEFAULT_LABEL: Record<DuplicateConflict["kind"], string> = {
  refused: "patients.duplicate.refused",
  possible: "patients.duplicate.possible",
  family: "patients.duplicate.needs_family_link",
};

/** The conflict a save's error carries, or null when it is not one of the guard's three 409s. */
export function duplicateConflict(err: { code?: string; labelKey?: string; data?: Record<string, unknown> } | null | undefined): DuplicateConflict | null {
  const kind = err?.code ? KIND[err.code] : undefined;
  if (!kind) return null;
  const matches = Array.isArray(err?.data?.matches) ? (err!.data!.matches as DuplicateMatch[]) : [];
  const total = typeof err?.data?.total === "number" ? (err!.data!.total as number) : matches.length;
  return { kind, labelKey: err?.labelKey || (err?.data?.labelKey as string | undefined) || DEFAULT_LABEL[kind], matches, total };
}

/** The fields the live check reads; it only runs once there is a name to compare. */
export function duplicateCheckInput(p: { firstName?: string; lastName?: string; dateOfBirth?: string; sex?: string; phone?: string; whatsapp?: string }) {
  if (!p.firstName?.trim()) return null;
  const pick = (v?: string) => (v && v.trim() ? v.trim() : undefined);
  return {
    firstName: p.firstName.trim(),
    lastName: pick(p.lastName),
    dateOfBirth: pick(p.dateOfBirth),
    sex: pick(p.sex),
    phone: pick(p.phone),
    whatsapp: pick(p.whatsapp),
  };
}

/** "EDWIN RAMOS ROMAN" with the doubled spaces of legacy names collapsed. */
export function matchName(m: Pick<DuplicateMatch, "firstName" | "lastName">): string {
  return [m.firstName, m.lastName].filter(Boolean).join(" ").replace(/\s+/g, " ").trim() || "—";
}

/**
 * cmr-be #865: a possible duplicate or a needed family link no longer blocks; the patient is saved and the
 * response carries `duplicateWarnings { matches, total }`. Null when there is nothing to tell.
 */
export function savedDuplicateWarnings(saved: unknown): { matches: DuplicateMatch[]; total: number } | null {
  const w = (saved as { duplicateWarnings?: { matches?: unknown; total?: unknown } | null } | null)?.duplicateWarnings;
  let matches = Array.isArray(w?.matches) ? (w!.matches as DuplicateMatch[]) : [];
  if (matches.length === 0) return null;
  // `same-person` (same name AND same phone, cmr-be #866) goes first: it is the one most likely to be a
  // second record of the same patient. The BE already lists it first; sorting keeps it so regardless.
  matches = [...matches].sort((a, b) => Number(b.rule === "same-person") - Number(a.rule === "same-person"));
  return { matches, total: typeof w?.total === "number" ? (w!.total as number) : matches.length };
}
