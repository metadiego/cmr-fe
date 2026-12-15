"use client";

import * as React from "react";

import { getWhatsAppStatus, type WhatsAppStatus } from "@/lib/api/whatsapp";

const POLL_MS = 60_000; // la sesión de WhatsApp se puede caer en cualquier momento (handoff)

// Estado del relé de WhatsApp (nuestro número, no wa.me): se consulta al entrar y cada 60s, para que
// el botón se deshabilite solo si la sesión se cae mientras la pantalla sigue abierta.
export function useWhatsAppStatus(centerId: string | null | undefined): WhatsAppStatus | null {
  const [status, setStatus] = React.useState<WhatsAppStatus | null>(null);

  React.useEffect(() => {
    if (!centerId) return; // sin centro: no hay nada que consultar, `status` no se resetea sincrónico
    let active = true;
    const load = () => getWhatsAppStatus(centerId).then((s) => active && setStatus(s)).catch(() => active && setStatus(null));
    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [centerId]);

  return centerId ? status : null;
}
