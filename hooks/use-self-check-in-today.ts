"use client";

import * as React from "react";

import { getSelfCheckInToday, type SelfCheckInToday } from "@/lib/api/self-check-in";
import { useResource } from "@/hooks/use-resource";

// Every few minutes while the view stays open (handoff .personal/handoff-autoregistro-aviso-contador-icono.md
// §4) — a safety net; the primary refresh is the caller calling `refresh()` off the autoregistro SSE event.
const SAFETY_NET_MS = 3 * 60 * 1000;

// Backs both the QR button's badge (count) and the patient list's mini icon (patientIds). Silent
// refresh (useResource.refresh, not reload) so the badge/icons never flash back to empty mid-day.
export function useSelfCheckInToday(centerId: string | undefined): {
  count: number;
  arrivedAt: Map<string, string>;
  refresh: () => void;
} {
  const res = useResource<SelfCheckInToday>(
    () => (centerId ? getSelfCheckInToday(centerId) : Promise.resolve({ date: "", count: 0, patients: [] })),
    [centerId],
  );

  React.useEffect(() => {
    if (!centerId) return;
    const id = setInterval(res.refresh, SAFETY_NET_MS);
    return () => clearInterval(id);
  }, [centerId, res.refresh]);

  const data = res.state.kind === "ok" ? res.state.data : null;
  const arrivedAt = React.useMemo(
    () => new Map((data?.patients ?? []).map((p) => [p.patientId, p.arrivedAt])),
    [data],
  );
  return { count: data?.count ?? 0, arrivedAt, refresh: res.refresh };
}
