// Small pieces of the patient's next appointment: its shape, the return shortcuts and day arithmetic.
// Which appointment is the next one, and whether one may be booked: lib/agenda/return-visit.ts.

import type { StagedRow } from "../lifecycle/stage-groups.ts";
import { dayOfWeekUTC } from "./booking/holidays.ts";

/** A medical appointment: its old status and/or its stage columns (read through `stagesOf`). */
export type NextAppointmentCandidate = StagedRow & {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string | null; // HH:mm[:ss]
};

// "When is the patient back?" shortcuts, in days from TODAY (not from the current appointment: the
// question at the desk is "in a month", counted from now).
export const RETURN_SHORTCUTS = [
  { key: "quick1w", days: 7 },
  { key: "quick2w", days: 14 },
  { key: "quick1m", days: 30 },
  { key: "quick3m", days: 90 },
] as const;

export type ReturnShortcutKey = (typeof RETURN_SHORTCUTS)[number]["key"];

// A calendar day + N days, as a calendar day. Pure UTC arithmetic on the day, so no timezone can shift it.
export function addDaysToDay(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

// Handoff-citas-domingos-y-feriados: with no doctor chosen yet, a return-date chip can only skip
// Sunday client-side (holidays need the BE/doctor's own schedule) — the BE corrects the rest on save.
export function skipSundayClient(day: string): string {
  let d = day;
  while (dayOfWeekUTC(d) === 0) d = addDaysToDay(d, 1);
  return d;
}
