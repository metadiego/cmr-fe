import { test } from "node:test";
import assert from "node:assert/strict";

import type { BookingResult } from "../agenda/booking/booking-result.ts";
import {
  bookingSourceTargets,
  callRowValue,
  isJustEndedCall,
  numberPendingShown,
  otherTodayOpen,
  pickBody,
  pickFromValue,
  saveBookingSource,
  noCallsToday,
  sourceOptions,
  type BookingSourceBody,
  type CurrentCall,
  type MyCall,
  type MyCallsToday,
} from "./booking-source.ts";

const result = (over: Partial<BookingResult> = {}): BookingResult => ({
  mode: "booked",
  patient: { id: "p1", name: "María Pérez" },
  center: { id: "c1", name: "CMR Caguas" },
  items: [{ date: "2026-12-23", time: "10:00", typeName: "Consulta", kind: "medical", id: "a1" }],
  skipped: [],
  warnings: [],
  ...over,
});

const call = (callId: string, direction: MyCall["direction"], over: Partial<MyCall> = {}): MyCall => ({
  callId,
  number: "+17875551234",
  direction,
  answeredAt: "2026-12-22T14:42:00Z",
  isPatientNumber: false,
  ...over,
});

const live: CurrentCall = {
  number: "+17875559999",
  direction: "entrante",
  startedAt: "2026-12-22T15:00:00Z",
  isPatientNumber: true,
  endedAt: null,
};

const calls = (over: Partial<MyCallsToday> = {}): MyCallsToday => ({
  ask: true,
  current: null,
  lastReceived: call("in1", "entrante"),
  lastMade: call("out1", "saliente"),
  today: [call("in1", "entrante"), call("out1", "saliente"), call("in0", "entrante")],
  ...over,
});

test("bookingSourceTargets: a new booking asks about its medical appointments", () => {
  assert.deepEqual(bookingSourceTargets(result()), ["a1"]);
});

test("bookingSourceTargets: a reschedule (moved) never asks, so the API is not called", () => {
  assert.deepEqual(bookingSourceTargets(result({ mode: "moved" })), []);
});

test("bookingSourceTargets: a reprint (upcoming) never asks", () => {
  assert.deepEqual(bookingSourceTargets(result({ mode: "upcoming" })), []);
});

test("bookingSourceTargets: service sessions alone never ask", () => {
  const r = result({ items: [{ date: "2026-12-23", time: "10:00", typeName: "Láser", kind: "service", id: "s1" }] });
  assert.deepEqual(bookingSourceTargets(r), []);
});

test("bookingSourceTargets: a medical item without id is skipped; several medical items each count once", () => {
  const r = result({
    items: [
      { date: "2026-12-23", time: "10:00", typeName: "Consulta", kind: "medical", id: "a1" },
      { date: "2026-12-23", time: "10:30", typeName: "Consulta", kind: "medical", id: "a2" },
      { date: "2026-12-23", time: "11:00", typeName: "Consulta", kind: "medical" },
      { date: "2026-12-23", time: "11:30", typeName: "Láser", kind: "service", id: "s1" },
    ],
  });
  assert.deepEqual(bookingSourceTargets(r), ["a1", "a2"]);
});

test("isJustEndedCall: a live call (endedAt null) is not just-ended", () => {
  assert.equal(isJustEndedCall(live), false);
});

test("isJustEndedCall: a call with an endedAt timestamp is just-ended", () => {
  assert.equal(isJustEndedCall({ ...live, endedAt: "2026-12-28T15:05:00Z" }), true);
});

test("numberPendingShown: an outbound call with no number yet and numberPending reads as pending (cmr-be #999)", () => {
  const outbound: CurrentCall = { ...live, number: null, direction: "saliente", numberPending: true };
  assert.equal(numberPendingShown(outbound), true);
});

test("numberPendingShown: a withheld inbound number is NOT read as pending, even with the flag unset", () => {
  const inbound: CurrentCall = { ...live, number: null, direction: "entrante" };
  assert.equal(numberPendingShown(inbound), false);
});

test("numberPendingShown: a known number is never read as pending, flag or not", () => {
  assert.equal(numberPendingShown({ ...live, numberPending: true }), false);
});

test("bookingSourceTargets: without a patient id there is nothing to ask", () => {
  assert.deepEqual(bookingSourceTargets(result({ patient: { name: "X" } })), []);
});

test("sourceOptions: without lastMade that option is hidden", () => {
  assert.deepEqual(sourceOptions(calls({ lastMade: null })), {
    current: false,
    lastReceived: true,
    lastMade: false,
    otherToday: true,
  });
});

test("sourceOptions: no calls today hides «Otra llamada de hoy»", () => {
  assert.deepEqual(sourceOptions(calls({ lastReceived: null, lastMade: null, today: [] })), {
    current: false,
    lastReceived: false,
    lastMade: false,
    otherToday: false,
  });
});

test("pickBody: each option maps to its choice and call", () => {
  const c = calls();
  assert.deepEqual(pickBody({ choice: "last_received" }, c), { callId: "in1", choice: "last_received" });
  assert.deepEqual(pickBody({ choice: "last_made" }, c), { callId: "out1", choice: "last_made" });
  assert.deepEqual(pickBody({ choice: "other_today", callId: "in0" }, c), { callId: "in0", choice: "other_today" });
  assert.deepEqual(pickBody({ choice: "none" }, c), { callId: null, choice: "none" });
});

test("pickBody: a pick pointing at a call that is not listed gives null", () => {
  assert.equal(pickBody({ choice: "last_made" }, calls({ lastMade: null })), null);
  assert.equal(pickBody({ choice: "other_today", callId: "nope" }, calls()), null);
});

test("saveBookingSource: «No salió» sends {callId: null, choice: none} once per medical appointment", async () => {
  const sent: [string, BookingSourceBody][] = [];
  await saveBookingSource(["a1", "a2"], { callId: null, choice: "none" }, async (id, b) => void sent.push([id, b]));
  assert.deepEqual(sent, [
    ["a1", { callId: null, choice: "none" }],
    ["a2", { callId: null, choice: "none" }],
  ]);
});

test("saveBookingSource: a 409 is retried once", async () => {
  let n = 0;
  await saveBookingSource(["a1"], { callId: "in1", choice: "last_received" }, async () => {
    n++;
    if (n === 1) throw Object.assign(new Error("conflict"), { status: 409 });
  });
  assert.equal(n, 2);
});

test("saveBookingSource: a 422 is thrown (the modal stays open) and the next appointment is not sent", async () => {
  const sent: string[] = [];
  const err = Object.assign(new Error("not yours"), { status: 422, labelKey: "callcenter.booking_source.call_not_yours" });
  await assert.rejects(
    saveBookingSource(["a1", "a2"], { callId: "x", choice: "other_today" }, async (id) => {
      sent.push(id);
      throw err;
    }),
    (e) => e === err,
  );
  assert.deepEqual(sent, ["a1"]);
});

test("saveBookingSource: a second 409 is thrown, not retried forever", async () => {
  let n = 0;
  await assert.rejects(
    saveBookingSource(["a1"], { callId: null, choice: "none" }, async () => {
      n++;
      throw Object.assign(new Error("conflict"), { status: 409 });
    }),
  );
  assert.equal(n, 2);
});

test("pickFromValue: nothing chosen, or «Otra» open with no call yet, is no pick (Guardar stays off)", () => {
  assert.equal(pickFromValue(null), null);
  assert.equal(pickFromValue(""), null);
  assert.equal(pickFromValue("other_today"), null);
  assert.equal(pickFromValue("call:"), null);
});

test("pickFromValue: options and call rows", () => {
  assert.deepEqual(pickFromValue("last_received"), { choice: "last_received" });
  assert.deepEqual(pickFromValue("last_made"), { choice: "last_made" });
  assert.deepEqual(pickFromValue("none"), { choice: "none" });
  assert.deepEqual(pickFromValue(callRowValue("in0")), { choice: "other_today", callId: "in0" });
});

test("otherTodayOpen: open on «Otra» and on any of its rows, closed otherwise", () => {
  assert.equal(otherTodayOpen("other_today"), true);
  assert.equal(otherTodayOpen(callRowValue("in0")), true);
  assert.equal(otherTodayOpen("none"), false);
  assert.equal(otherTodayOpen(null), false);
});

test("noCallsToday: true only when there is no last received, no last made and no call today", () => {
  assert.equal(noCallsToday(calls({ lastReceived: null, lastMade: null, today: [] })), true);
  assert.equal(noCallsToday(calls({ lastMade: null, today: [] })), false);
  assert.equal(noCallsToday(calls({ lastReceived: null, today: [] })), false);
  assert.equal(noCallsToday(calls({ lastReceived: null, lastMade: null })), false);
});

test("sourceOptions: «La llamada en curso» only while a call is in progress", () => {
  assert.equal(sourceOptions(calls()).current, false);
  assert.equal(sourceOptions(calls({ current: live })).current, true);
});

test("pickBody: current goes without a call id; it needs a call in progress", () => {
  assert.deepEqual(pickBody({ choice: "current" }, calls({ current: live })), { callId: null, choice: "current" });
  assert.equal(pickBody({ choice: "current" }, calls()), null);
});

test("pickFromValue: current", () => {
  assert.deepEqual(pickFromValue("current"), { choice: "current" });
});

test("noCallsToday: a call in progress counts, so the question is asked", () => {
  assert.equal(noCallsToday(calls({ current: live, lastReceived: null, lastMade: null, today: [] })), false);
});

