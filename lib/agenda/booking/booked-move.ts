// Moving one of «Ya agendadas» in place, from the patient desk's «Programar terapias» (owner 1-dec-2026,
// spec docs/specs/cambiar-fecha-desde-ya-agendadas.md). Pure, tested. Who may move what is the rail's own
// rule (railActions), with each permission checked in the ROW's center, not only the active one.

import { permissionAliases } from "../../rbac/permission-aliases.ts"
import { normalizeTime } from "./availability.ts"
import { railActions, type PatientAppointment, type RailActions } from "./patient-appointments.ts"
import { rejectDate, type DateRejection } from "./series-edit.ts"

/** The permissions railActions asks about for a move or a cancel, by their English name (what the BE
 * answers to). */
export const BOOKED_ROW_PERMISSIONS = [
  "appointments.update",
  "appointments.create",
  "frontdesk.update",
  "frontdesk.create",
] as const

/** Centers per permission (`/me/centros-donde-puedo`); null = not known (loading or failed). */
export type HeldCenters = Partial<Record<string, readonly string[] | null>>

/** What the rail's rule offers for this row, with each permission checked in the row's own center. */
function bookedActions(
  a: PatientAppointment,
  held: HeldCenters,
  fallbackCenter: string | undefined,
  todayIso: string,
  nowTime: string
): RailActions | null {
  const center = a.centerId ?? fallbackCenter
  if (!center || a.date < todayIso) return null
  const can = (perm: string) => {
    const names = permissionAliases(perm)
    return Object.entries(held).some(
      ([k, ids]) => names.includes(k) && !!ids?.includes(center)
    )
  }
  return railActions(a, { past: false, can, todayIso, nowTime })
}

/** Whether this row can be moved here: started / past rows never; the rest by permission in its center. */
export function canMoveBooked(...args: Parameters<typeof bookedActions>): boolean {
  return bookedActions(...args)?.move ?? false
}

/**
 * Whether this row can be cancelled here. Never once the patient arrived: the BE then records «not
 * served» instead of a cancel, and that is the desk's own row menu, which says so.
 */
export function canCancelBooked(...args: Parameters<typeof bookedActions>): boolean {
  return !args[0].showedUp && (bookedActions(...args)?.cancel ?? false)
}

export type MoveCheck =
  | { ok: true; date: string; time: string | undefined }
  | { ok: false; reason: DateRejection | "unchanged" | "noDate" }

/** The move the picker would send, or why not (same day rules as the booking rows: no past, no Sunday). */
export function checkMove(
  a: Pick<PatientAppointment, "date" | "time">,
  date: string,
  time: string | undefined,
  todayIso: string
): MoveCheck {
  if (!date) return { ok: false, reason: "noDate" }
  const rejected = rejectDate([], null, date, todayIso)
  if (rejected) return { ok: false, reason: rejected }
  const t = time ? normalizeTime(time) : undefined
  const same =
    date === a.date.slice(0, 10) &&
    (t ?? null) === (a.time ? normalizeTime(a.time) : null)
  if (same) return { ok: false, reason: "unchanged" }
  return { ok: true, date, time: t }
}
