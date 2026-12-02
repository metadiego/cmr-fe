"use client";

import * as React from "react";

import { getPanelConfiguracion } from "@/lib/api/configuracion-panel";
import { useResource } from "@/hooks/use-resource";

// Whether the active center has self check-in switched on (Configuración → Panel de configuración
// general → "Autoregistro de pacientes"), to HIDE the QR button there — not just leave it non-
// functional. No dedicated read endpoint exists for this one flag (the BE's settings route is write-
// only), so this reads the general panel and picks out `selfCheckInEnabled`. Fails open (shows the
// button) while loading or on a read error: hiding it by default on a transient glitch would be worse
// than a button that fails loudly when actually clicked.
export function useSelfCheckInEnabled(centerId: string | undefined): boolean {
  const res = useResource(
    () => (centerId ? getPanelConfiguracion(centerId) : Promise.resolve([])),
    [centerId],
  );
  return React.useMemo(() => {
    if (res.state.kind !== "ok") return true;
    const item = res.state.data.find((i) => i.clave === "selfCheckInEnabled");
    return item ? item.valor !== false : true;
  }, [res.state]);
}
