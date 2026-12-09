// Pure side of the patient duplicate guard (cmr-be #857/#865/#866): what the live check should send, how a
// match reads, and the warnings a save came back with. Tested in duplicate-guard.test.ts.
import type { DuplicateMatch } from "../api/patient-duplicates.ts";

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
