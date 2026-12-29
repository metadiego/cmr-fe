// Type-only imports: the test runner must never load app code (see recurring-plan.ts).
import type { SlotLibre } from "../../api/citas.ts";
import type { Availability } from "../../api/resources.ts";
import type { EngineWarning } from "../../api/resources.ts";

// Availability model for the booking calendar: one shape for medical bands and service slots.
// Every time is normalised to "HH:mm" before it is compared (endpoints answer "7:00", "07:00", "07:00:00").

export type TimeWindow = "any" | "morning" | "afternoon";
export type SlotState = "open" | "full" | "unavailable";

export interface BookingSlot {
  time: string; // HH:mm
  capacity: number;
  free: number;
  state: SlotState;
  reasonKey: string | null;
}

export interface DaySlots {
  date: string;
  slots: BookingSlot[];
  /**
   * Services only: the session length (Availability.minutes). The BE counts free stations per START
   * slot, so summing them over slots counts one station once per start it could take;
   * day/window/week numbers turn that sum into sessions (see sessionsThatFit). Absent for medical.
   */
  sessionMinutes?: number;
  /** Services only: minutes between the day's starts (30 when the BE does not say). */
  stepMinutes?: number;
  /** Services on the new engine only: what it cannot check for this service (shown as a soft notice). */
  engineWarnings?: EngineWarning[];
  /** Medical only: a band is bookable until start + bandMinutes (hourly bands), not just until start. */
  bandMinutes?: number;
  /** Today: how many times dropPastTimes removed (so "nothing left" is told from "closed"). */
  droppedPast?: number;
}

/** Minutes between starts when the BE does not say (before be#997). */
export const SERVICE_SLOT_MINUTES = 30;
/** The BE's own unit: a service with no start step starts every 5 minutes. */
export const FINEST_STEP_MINUTES = 5;
/** Medical bands are whole hours (available-slots). */
export const MEDICAL_BAND_MINUTES = 60;

function toMinutes(t: string): number {
  const [h, m] = normalizeTime(t).split(":").map(Number);
  return h * 60 + m;
}

/**
 * How many sessions fit in these starts. The BE's free count is per START, and one session uses up the
 * starts it runs over: so each start in order takes what is free there and is not in use by a session
 * placed before it. 7:15 to 7:45 every 5 minutes with 15-minute sessions = 3 (7:15, 7:30, 7:45).
 * Medical days (no sessionMinutes): the plain sum. `starts` come in time order, as DaySlots has them.
 */
export function sessionsThatFit(
  day: Pick<DaySlots, "sessionMinutes" | "stepMinutes">,
  starts: readonly BookingSlot[],
  count: "free" | "capacity" = "free",
): number {
  const holds = Math.max(day.sessionMinutes ?? 0, day.stepMinutes ?? SERVICE_SLOT_MINUTES);
  let running: { until: number; n: number }[] = [];
  let total = 0;
  for (const s of starts) {
    const room = Math.max(s[count], 0);
    if (day.sessionMinutes == null) {
      total += room;
      continue;
    }
    const at = toMinutes(s.time);
    running = running.filter((r) => r.until > at);
    const n = Math.max(room - running.reduce((sum, r) => sum + r.n, 0), 0);
    if (n > 0) running.push({ until: at + holds, n });
    total += n;
  }
  return total;
}

export function normalizeTime(t: string): string {
  const [h = "0", m = "00"] = t.split(":");
  return `${h.padStart(2, "0")}:${m.slice(0, 2).padStart(2, "0")}`;
}

function byTime(a: BookingSlot, b: BookingSlot): number {
  return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
}

export function fromMedicalBands(date: string, bands: SlotLibre[]): DaySlots {
  const slots: BookingSlot[] = bands.map((b) => ({
    time: normalizeTime(b.time),
    capacity: b.capacity,
    free: b.free,
    state: b.free > 0 ? "open" : "full",
    reasonKey: null,
  }));
  return { date, slots: slots.sort(byTime), bandMinutes: MEDICAL_BAND_MINUTES };
}

// null = the service has no resource configured: the month must show "not set up", not "0 free".
// A start whose session would end after the last slot's end (closing) is unavailable, "ends after
// closing". Holiday / cut-off reasons stay unavailable; `therapies.noStaff` is a warning, not a block:
// the BE books anyway (and says noStaff when the technicians on shift are merely all busy), so it is
// "full" (overbookable), like `therapies.full`.
export function fromServiceAvailability(date: string, a: Availability): DaySlots | null {
  if (!a.configured) return null;
  const times = a.slots.map((s) => toMinutes(s.time));
  const step = a.startStepMinutes === undefined ? SERVICE_SLOT_MINUTES : (a.startStepMinutes ?? FINEST_STEP_MINUTES);
  const closing = a.closesAt
    ? toMinutes(a.closesAt)
    : times.length
      ? Math.max(...times) + Math.min(step, SERVICE_SLOT_MINUTES)
      : null;
  const minutes = a.minutes ?? 0;
  const slots: BookingSlot[] = a.slots.map((s) => {
    const time = normalizeTime(s.time);
    const reasonKey = s.reasonKey ?? null;
    if (closing != null && minutes > 0 && toMinutes(time) + minutes > closing) {
      return { time, capacity: 0, free: 0, state: "unavailable", reasonKey: "therapies.endsAfterClosing" };
    }
    if (s.fits) {
      const free = s.freeStations ?? 1;
      return { time, capacity: Math.max(free, 1), free, state: "open", reasonKey };
    }
    if (
      reasonKey === "therapies.full" ||
      reasonKey === "therapies.noStaff" ||
      reasonKey === "therapies.overMaxPerPatient"
    ) {
      return { time, capacity: 1, free: 0, state: "full", reasonKey };
    }
    return { time, capacity: 0, free: 0, state: "unavailable", reasonKey };
  });
  const out: DaySlots = { date, slots: slots.sort(byTime), sessionMinutes: minutes, stepMinutes: step };
  if (a.engineWarnings?.length) out.engineWarnings = a.engineWarnings;
  return out;
}

export function inWindow(time: string, w: TimeWindow): boolean {
  if (w === "any") return true;
  const morning = normalizeTime(time) < "12:00";
  return w === "morning" ? morning : !morning;
}

/** Free spots in the window: medical = Σ free per band; services = sessions that fit (sessionsThatFit). */
export function freeIn(day: DaySlots, w: TimeWindow): number {
  return sessionsThatFit(day, day.slots.filter((s) => inWindow(s.time, w)));
}

export function bookedIn(day: DaySlots): { booked: number; capacity: number } {
  let booked = 0;
  let capacity = 0;
  for (const s of day.slots) {
    if (s.state === "unavailable") continue;
    capacity += s.capacity;
    booked += s.capacity - s.free;
  }
  return { booked, capacity };
}

export function freeBucket(n: number): "full" | "low" | "some" | "many" {
  if (n <= 0) return "full";
  if (n <= 3) return "low";
  if (n <= 8) return "some";
  return "many";
}

export function bookedBucket(booked: number, capacity: number): 0 | 1 | 2 | 3 | 4 {
  if (capacity <= 0) return 0;
  const r = booked / capacity;
  if (r < 0.25) return 0;
  if (r < 0.5) return 1;
  if (r < 0.75) return 2;
  if (r < 0.95) return 3;
  return 4;
}

/**
 * Today's times that already passed are gone: drops slots before `nowTime` when the day is today (same
 * rule as `nextFree`: a slot at exactly `nowTime` stays). A medical band (bandMinutes) stays until its
 * end: the 09:00 band is still bookable at 09:40. Other days come back unchanged (same object).
 */
export function dropPastTimes(day: DaySlots, todayIso: string, nowTime: string): DaySlots {
  if (day.date !== todayIso) return day;
  const now = toMinutes(nowTime);
  const band = day.bandMinutes ?? 0;
  const slots = day.slots.filter((s) => {
    const start = toMinutes(s.time);
    return start >= now || (band > 0 && start + band > now);
  });
  return { ...day, slots, droppedPast: (day.droppedPast ?? 0) + day.slots.length - slots.length };
}

export function nextFree(
  days: DaySlots[],
  w: TimeWindow,
  n: number,
  from: { date: string; time?: string },
): { date: string; time: string }[] {
  const fromTime = from.time ? normalizeTime(from.time) : null;
  const out: { date: string; time: string }[] = [];
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const d of sorted) {
    if (d.date < from.date) continue;
    for (const s of d.slots) {
      if (s.free <= 0 || !inWindow(s.time, w)) continue;
      if (d.date === from.date && fromTime && s.time < fromTime) continue;
      out.push({ date: d.date, time: s.time });
      if (out.length >= n) return out;
    }
  }
  return out;
}
