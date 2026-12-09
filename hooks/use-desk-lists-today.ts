"use client";

import * as React from "react";

import { getDeskListsToday, type DeskListPatientEntry, type DeskListToday } from "@/lib/api/desk-lists";
import { useResource } from "@/hooks/use-resource";

// Safety net while the view stays open — the primary refresh is the caller calling `refresh()` off
// the SSE `entity: "desk-list"` event (same pattern as useSelfCheckInToday).
const SAFETY_NET_MS = 3 * 60 * 1000;

export interface DeskListView {
  slug: string;
  labelKey: string;
  icon: string;
  color: string;
  count: number;
  /** In arrival order (the BE's own order) — the top bar filter must keep it, never re-sort. */
  patientIds: string[];
  addedAt: Map<string, string>;
  /** The raw, BE-ordered entries (cmr-be #805: inClinic first, then pharmacy-only) — the filtered
   * view paints from THESE, never from the board's own filtered rows (handoff: "no filtrando las
   * filas del tablero"), since a pharmacy-only booking has no row on the board at all. */
  entries: DeskListPatientEntry[];
}

// Backs the patient header's checkbox, the patient list's mini icons and the top bar's filter
// bubbles. Data-driven: whatever lists GET /desk-lists/today returns, this hook exposes as-is — no
// list slug is special-cased here or in any of its callers.
export function useDeskListsToday(centerId: string | undefined): { lists: DeskListView[]; refresh: () => void } {
  const res = useResource<DeskListToday[]>(
    () => (centerId ? getDeskListsToday(centerId) : Promise.resolve([])),
    [centerId],
  );

  React.useEffect(() => {
    if (!centerId) return;
    const id = setInterval(res.refresh, SAFETY_NET_MS);
    return () => clearInterval(id);
  }, [centerId, res.refresh]);

  const lists = React.useMemo<DeskListView[]>(
    () =>
      (res.state.kind === "ok" ? res.state.data : []).map((l) => ({
        slug: l.slug,
        labelKey: l.labelKey,
        icon: l.icon,
        color: l.color,
        count: l.count,
        patientIds: l.patients.map((p) => p.patientId),
        addedAt: new Map(l.patients.map((p) => [p.patientId, p.addedAt])),
        entries: l.patients,
      })),
    [res.state],
  );
  return { lists, refresh: res.refresh };
}
