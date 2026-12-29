import { test } from "node:test";
import assert from "node:assert/strict";

import type { Availability } from "../../api/resources.ts";
import { freeIn, fromServiceAvailability, sessionsThatFit, type BookingSlot } from "./availability.ts";
import { firstStart, startHours } from "./start-hours.ts";
import { weekCell } from "./week.ts";

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const starts = (from: number, to: number, step: number) =>
  Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => ({ time: hhmm(from + i * step) }));
const at = (time: string, free: number): BookingSlot => ({ time, free, capacity: Math.max(free, 1), state: free ? "open" : "full", reasonKey: null });
/** A 07:00–17:00 day of a service, every start free. */
const service = (minutes: number, step: number, free = 1): Availability => ({
  configured: true,
  minutes,
  closesAt: "17:00",
  startStepMinutes: step,
  slots: starts(420, 1021 - minutes, step).map((s) => ({ ...s, fits: true, freeStations: free })),
});

test("startHours: one or two starts an hour stay a flat list", () => {
  assert.equal(startHours(starts(420, 1020, 60)), null);
  assert.equal(startHours(starts(420, 1020, 30)), null);
  assert.equal(startHours([]), null);
});

test("startHours: a start every 5 minutes is grouped by hour, in order", () => {
  const g = startHours(starts(420, 545, 5))!;
  assert.deepEqual(g.map((h) => [h.hour, h.starts.length]), [["07", 12], ["08", 12], ["09", 1]]);
  assert.equal(g[1].starts[0].time, "08:00");
});

test("firstStart: the first free start, else the first bookable one", () => {
  const list = [{ t: 1, free: false, ok: false }, { t: 2, free: false, ok: true }, { t: 3, free: true, ok: true }];
  assert.equal(firstStart(list, (s) => s.free, (s) => s.ok)?.t, 3);
  assert.equal(firstStart(list.slice(0, 2), (s) => s.free, (s) => s.ok)?.t, 2);
  assert.equal(firstStart(list.slice(0, 1), (s) => s.free, (s) => s.ok), undefined);
});

test("an hour's sessions with a start every 5 minutes: 15 min = 4, 20 = 3, 30 = 2, 60 = 1 per spot", () => {
  for (const [minutes, sessions] of [[15, 4], [20, 3], [30, 2], [60, 1]])
    assert.equal(weekCell(fromServiceAvailability("2026-12-30", service(minutes, 5))!, "09", "any")?.free, sessions);
});

test("whole-hour starts: every free spot of the hour is a session, however long", () => {
  assert.equal(weekCell(fromServiceAvailability("2026-12-30", service(60, 60, 3))!, "09", "any")?.free, 3);
  assert.equal(weekCell(fromServiceAvailability("2026-12-30", service(15, 60, 3))!, "09", "any")?.free, 3);
});

test("the last start left free counts as one session, never as full", () => {
  assert.equal(sessionsThatFit({ sessionMinutes: 60, stepMinutes: 5 }, [at("07:55", 1)]), 1);
  assert.equal(sessionsThatFit({ sessionMinutes: 60, stepMinutes: 5 }, [at("07:55", 0)]), 0);
});

test("one session booked at the hour leaves the other three (15 min, one room: 8:15 to 8:45 free)", () => {
  const taken = ["08:00", "08:05", "08:10", "08:50", "08:55"];
  const day = service(15, 5);
  const d = fromServiceAvailability("2026-12-30", {
    ...day,
    slots: day.slots.map((s) => (taken.includes(s.time) ? { ...s, fits: false, freeStations: 0, reasonKey: "therapies.full" } : s)),
  })!;
  const cell = weekCell(d, "08", "any")!;
  assert.deepEqual([cell.free, cell.booked, cell.time], [3, 1, "08:15"]);
});

test("free starts apart from each other are a session each; more rooms at a later start add theirs", () => {
  const day = { sessionMinutes: 30, stepMinutes: 5 };
  assert.equal(sessionsThatFit(day, [at("08:00", 1), at("08:30", 1)]), 2);
  assert.equal(sessionsThatFit(day, [at("08:00", 1), at("08:05", 3)]), 3);
});

test("medical bands (no session length) are the plain sum", () => {
  assert.equal(sessionsThatFit({}, [at("08:00", 3), at("09:00", 4)]), 7);
});

test("closing is the one the BE says: with whole-hour starts the 16:00 hour is still bookable", () => {
  const d = fromServiceAvailability("2026-12-30", service(60, 60, 1))!;
  assert.equal(d.slots.at(-1)?.time, "16:00");
  assert.equal(d.slots.at(-1)?.state, "open");
  assert.equal(freeIn(d, "any"), 10);
  const late = fromServiceAvailability("2026-12-30", { ...service(60, 60), slots: [{ time: "16:30", fits: true }] })!;
  assert.equal(late.slots[0].reasonKey, "therapies.endsAfterClosing");
});

test("no start step means every 5 minutes; a BE that does not say means half hours", () => {
  assert.equal(fromServiceAvailability("2026-12-30", { ...service(15, 5), startStepMinutes: null })?.stepMinutes, 5);
  assert.equal(fromServiceAvailability("2026-12-30", { ...service(15, 5), startStepMinutes: undefined })?.stepMinutes, 30);
});
