// Booking the patient's RETURN from the consultation board («Próxima cita», and after «Asistido»): which
// appointment is the next one, whether a new one may be booked yet, and how the dialog's time starts.
// Every return leaves with a time: without one the reminder service cannot text the patient.

import {
  BEFORE_ARRIVAL,
  LIVE,
  NOT_OCCUPYING_THE_DAY,
  rowInGroups,
} from "../lifecycle/stage-groups.ts";
import { addMinutes } from "./calendar.ts";
import type { NextAppointmentCandidate } from "./next-appointment.ts";

export type ReturnVisitPlan<T> =
  | { kind: "book" }
  | { kind: "move"; appointment: T }
  /** An appointment of the patient is still open: booking now would move it instead of adding one. */
  | { kind: "visitOpen" };

const dayOf = (d: string) => String(d).slice(0, 10);
const hm = (t: string | null | undefined) => (t ? String(t).slice(0, 5) : "");

/**
 * What the «Próxima cita» of `visit` (the row on screen) opens. The next appointment is after the
 * visit's OWN day, not after today: a future day's board used to offer its own visit to be moved. The
 * BE keeps ONE live appointment per patient and center, until it is attended, so with the visit still
 * open a new booking would reschedule it (cmr-be `una-cita-por-paciente-y-dia.ts`).
 */
export function returnVisitPlan<T extends NextAppointmentCandidate>(
  visit: T,
  appointments: readonly T[],
  today: string,
): ReturnVisitPlan<T> {
  const ahead = appointments
    .filter((a) => a.id !== visit.id && dayOf(a.date) > dayOf(visit.date) && dayOf(a.date) >= today)
    .filter((a) => !rowInGroups("medical", a, NOT_OCCUPYING_THE_DAY))
    .sort((a, b) => dayOf(a.date).localeCompare(dayOf(b.date)) || hm(a.time).localeCompare(hm(b.time)));
  const next = ahead.find((a) => rowInGroups("medical", a, BEFORE_ARRIVAL.medical));
  if (next) return { kind: "move", appointment: next };
  if ([visit, ...ahead].some((a) => rowInGroups("medical", a, LIVE.medical))) return { kind: "visitOpen" };
  return { kind: "book" };
}

/**
 * How a change to an existing appointment is saved. Same day and type: an edit, which keeps the
 * appointment and its confirmation. Another day or type: the update refuses those, so a reschedule.
 */
export function moveAction(
  saved: { date: string; appointmentTypeId?: string | null },
  form: { date: string; appointmentTypeId: string },
): "edit" | "reschedule" {
  return dayOf(saved.date) === dayOf(form.date) && saved.appointmentTypeId === form.appointmentTypeId ? "edit" : "reschedule";
}

/**
 * The hours the appointment dialog opens with. A SAVED appointment without a time opens empty: it used
 * to show 09:00, which nobody chose, and saving anything else stored it. A return visit (`asksTime`)
 * opens empty too. The end always derives from the start unless it was saved.
 */
export function initialTimes(p: {
  saved?: { time?: string | null; endTime?: string | null } | null;
  preset?: string;
  asksTime: boolean;
  minutes: number;
}): { time: string; endTime: string } {
  const time = p.saved ? (p.saved.time ?? "") : (p.preset ?? (p.asksTime ? "" : "09:00"));
  return { time, endTime: p.saved?.endTime || (time ? addMinutes(time, p.minutes) : "") };
}

/** The saved hour, still on its saved day: kept even when the day's hours do not list it (10:30). */
export function keepsTime(
  saved: { date: string; time?: string | null } | null,
  form: { date: string; time: string },
): boolean {
  return !!saved?.time && dayOf(saved.date) === dayOf(form.date) && hm(saved.time) === hm(form.time);
}
