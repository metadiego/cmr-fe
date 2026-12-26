import { test } from "node:test";
import assert from "node:assert/strict";

import { initialTimes, keepsTime, moveAction, returnVisitPlan } from "./return-visit.ts";

const row = (id: string, date: string, bookingStatus: string, careStatus: string | null = null, time: string | null = null) =>
  ({ id, date, bookingStatus, careStatus, time }) as never;
const TODAY = "2026-12-24";

test("the visit on screen is never its own next appointment, even on a future day's board", () => {
  // The desk looks at Saturday's board on Thursday: Saturday's visit must not be offered to be moved.
  const visit = row("v", "2026-12-26", "confirmed");
  assert.deepEqual(returnVisitPlan(visit, [visit], TODAY), { kind: "visitOpen" });
});

test("a visit still open (booked to in consultation) cannot get a return: the BE would move it", () => {
  for (const [b, c] of [["booked", null], ["confirmed", null], ["arrived", "waiting"], ["arrived", "triage"], ["arrived", "in_consultation"]] as const) {
    assert.equal(returnVisitPlan(row("v", TODAY, b, c), [], TODAY).kind, "visitOpen", `${b}/${c}`);
  }
});

test("an attended visit with nothing ahead books a new one", () => {
  assert.deepEqual(returnVisitPlan(row("v", TODAY, "arrived", "done"), [], TODAY), { kind: "book" });
});

test("a cancelled or missed visit does not hold the return back", () => {
  assert.equal(returnVisitPlan(row("v", TODAY, "no_show"), [], TODAY).kind, "book");
  assert.equal(returnVisitPlan(row("v", TODAY, "cancelled"), [], TODAY).kind, "book");
});

test("an appointment already ahead is the one to change", () => {
  const next = row("n", "2027-01-08", "confirmed");
  const plan = returnVisitPlan(row("v", TODAY, "arrived", "done"), [row("x", "2027-01-02", "cancelled"), next], TODAY);
  assert.deepEqual(plan, { kind: "move", appointment: next });
});

test("on an old board, a visit that already happened since is not the next appointment", () => {
  const plan = returnVisitPlan(row("v", "2026-12-01", "arrived", "done"), [row("x", "2026-12-15", "arrived", "done")], TODAY);
  assert.deepEqual(plan, { kind: "book" });
});

test("another appointment of the patient under way today holds the return back", () => {
  const plan = returnVisitPlan(row("v", "2026-12-01", "arrived", "done"), [row("x", TODAY, "arrived", "waiting")], TODAY);
  assert.deepEqual(plan, { kind: "visitOpen" });
});

test("same day and type: an edit, so the confirmation is kept; another day or type: a reschedule", () => {
  const appt = { date: "2026-12-26", appointmentTypeId: "seg" };
  assert.equal(moveAction(appt, { date: "2026-12-26", appointmentTypeId: "seg" }), "edit");
  assert.equal(moveAction({ ...appt, date: "2026-12-26T00:00:00.000Z" }, { date: "2026-12-26", appointmentTypeId: "seg" }), "edit");
  assert.equal(moveAction(appt, { date: "2027-01-02", appointmentTypeId: "seg" }), "reschedule");
  assert.equal(moveAction(appt, { date: "2026-12-26", appointmentTypeId: "nueva" }), "reschedule");
});

test("a saved appointment without a time opens with the time empty, never an invented 09:00", () => {
  assert.deepEqual(initialTimes({ saved: { time: null }, asksTime: false, minutes: 30 }), { time: "", endTime: "" });
});

test("a saved time is shown as saved; its end is derived when missing", () => {
  assert.deepEqual(initialTimes({ saved: { time: "10:30", endTime: "11:15" }, asksTime: false, minutes: 30 }), { time: "10:30", endTime: "11:15" });
  assert.deepEqual(initialTimes({ saved: { time: "10:30" }, asksTime: true, minutes: 45 }), { time: "10:30", endTime: "11:15" });
});

test("a return visit opens with no time; the other new appointments keep their default", () => {
  assert.deepEqual(initialTimes({ asksTime: true, minutes: 30 }), { time: "", endTime: "" });
  assert.deepEqual(initialTimes({ asksTime: false, minutes: 30 }), { time: "09:00", endTime: "09:30" });
  assert.deepEqual(initialTimes({ preset: "14:00", asksTime: false, minutes: 30 }), { time: "14:00", endTime: "14:30" });
});

test("the saved hour stays on its own day even when the day's hours do not list it, not on another day", () => {
  const saved = { date: "2026-12-26", time: "10:30:00" };
  assert.equal(keepsTime(saved, { date: "2026-12-26", time: "10:30" }), true);
  assert.equal(keepsTime(saved, { date: "2027-01-02", time: "10:30" }), false);
  assert.equal(keepsTime({ date: "2026-12-26", time: null }, { date: "2026-12-26", time: "" }), false);
  assert.equal(keepsTime(null, { date: "2026-12-26", time: "10:30" }), false);
});
