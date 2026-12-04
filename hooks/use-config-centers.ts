"use client";

import * as React from "react";

import { useMe } from "@/hooks/use-me";
import { getMyCentros } from "@/lib/api/centers";
import { getMyPreferences } from "@/lib/api/preferences";
import { getActiveCentro, isClinicViewAll } from "@/lib/tenant";

export interface ConfigCenter {
  id: string;
  name: string;
  color: string | null;
}

type Estado =
  | { kind: "loading" }
  | { kind: "ok"; centers: ConfigCenter[] }
  // The person has operational centers, but the header's picker has none marked active yet (seen
  // on a full-access admin before they ever click Bayamón/Caguas/Ambos up top) — distinct from
  // `centers: []` above, which means zero centers EXIST for this user.
  | { kind: "none-active" }
  | { kind: "fail" };

// The header's active-center picker (components/center-selector.tsx) is the ONE place that
// decides which center a person is looking at: one center, or "Ambos". A Configuración screen
// with its own internal center <Select> duplicates that decision and can silently edit a center
// that isn't the one shown in the header (handoff apariencia-sigue-al-centro-activo, owner
// 03-dic-2026) — this hook resolves the same decision so every such screen stays in sync with it.
// With "Ambos" active, returns every operational center (render one column per center); otherwise
// the single active one.
export function useConfigCenters(): Estado {
  const me = useMe();
  const meActiveClinicId = me.kind === "ok" ? me.me.activeClinicId : null;
  const [state, setState] = React.useState<Estado>({ kind: "loading" });

  React.useEffect(() => {
    if (me.kind !== "ok") return;
    let active = true;
    Promise.all([getMyCentros(), getMyPreferences().catch(() => null)])
      .then(([centros, prefs]) => {
        if (!active) return;
        const colores = prefs?.effective?.colorPorCentro ?? {};
        const activeId = getActiveCentro() ?? meActiveClinicId;
        if (centros.length > 0 && !isClinicViewAll() && !activeId) {
          setState({ kind: "none-active" });
          return;
        }
        const visibles = isClinicViewAll() ? centros : centros.filter((c) => c.id === activeId);
        setState({
          kind: "ok",
          centers: visibles.map((c) => ({ id: c.id, name: c.name, color: colores[c.id] ?? null })),
        });
      })
      .catch(() => active && setState({ kind: "fail" }));
    return () => {
      active = false;
    };
  }, [me.kind, meActiveClinicId]);

  return state;
}
