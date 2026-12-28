import { NOT_ABOUT_THE_DAY } from "../api/live-refresh.ts"

const OF_ONE_PATIENT: ReadonlySet<string> = new Set([
  "sesion",
  "disponibilidad",
  "factura",
  "panel_notificacion", // accepting a notice writes who attends on the session
])

/**
 * Whether a live event can change the service boards of the open patient. `patientId` null = every
 * patient is on screen. In any doubt (no patient on the event, an unknown kind) it does: a desk
 * showing old data is worse than one extra load. See docs/specs/patient-desk-live-refresh.md.
 */
export function touchesBoardsOf(
  e: { entity: string; status?: { patientId?: string } },
  patientId: string | null
): boolean {
  // A consultation is not a row of a service board.
  if (e.entity === "cita" || NOT_ABOUT_THE_DAY.has(e.entity)) return false
  const whose = e.status?.patientId
  if (!OF_ONE_PATIENT.has(e.entity) || !whose || patientId === null) return true
  return whose === patientId
}
