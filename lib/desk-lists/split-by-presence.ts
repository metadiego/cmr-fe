import type { DeskListPatientEntry } from "@/lib/api/desk-lists";

export interface DeskListSplitResult<T extends { patientId: string }> {
  /** In-clinic entries, each resolved to its full board patient — BE arrival order kept. */
  inClinic: T[];
  /** Not in clinic (a pharmacy-only booking, cmr-be #805) — no board row exists for these. */
  pharmacyOnly: DeskListPatientEntry[];
}

// The top bar's desk-list filter must paint straight from the list's OWN entries, never by matching
// ids against the board's already-filtered rows (handoff .personal/handoff-citas-de-farmacia.md
// §"FE, solo esto" 3): a pharmacy-only booking has `inClinic: false` and no row on the board at all,
// so filtering the board's rows would silently drop it. `entries` keeps the BE's own order (in-clinic
// first, then pharmacy-only, each group in arrival order) — this only partitions it, never re-sorts.
export function splitDeskListEntries<T extends { patientId: string }>(
  entries: readonly DeskListPatientEntry[],
  boardPatients: readonly T[],
): DeskListSplitResult<T> {
  const byId = new Map(boardPatients.map((p) => [p.patientId, p]));
  const inClinic: T[] = [];
  const pharmacyOnly: DeskListPatientEntry[] = [];
  for (const entry of entries) {
    if (entry.inClinic) {
      const p = byId.get(entry.patientId);
      if (p) inClinic.push(p);
    } else {
      pharmacyOnly.push(entry);
    }
  }
  return { inClinic, pharmacyOnly };
}
