// «Anular paquete» (handoff anular-paquete, cmr-be #952): only an active package nobody used.
// The availability list already holds only active packages with sessions pending; "unused" is read from
// what it carries — nothing delivered and every session still pending (none refunded or transferred).
// The BE stays the authority (400 with its reason, shown as is).

import type { PaqueteDisponibilidad } from "../api/frontdesk.ts";

export const VOID_REASON_MIN = 3;

/** True when the package can be offered «Anular paquete». */
export function canVoidPackage(p: PaqueteDisponibilidad): boolean {
  if (!p.id) return false;
  const totales = Number(p.totalSessions ?? p.total ?? 0);
  const entregadas = Number(p.deliveredSessions ?? p.entregadas ?? 0);
  const pending = p.pendiente ?? p.pendientes;
  return entregadas === 0 && totales > 0 && (pending == null || pending === totales);
}

/** The reason as sent: trimmed, or null while it is shorter than the BE minimum. */
export function voidReason(raw: string): string | null {
  const r = raw.trim();
  return r.length >= VOID_REASON_MIN ? r : null;
}
