import { test } from "node:test";
import assert from "node:assert/strict";

import type { BookingResult } from "../agenda/booking/booking-result.ts";
import {
  NOT_LISTED,
  bookingSourceTargets,
  firstRows,
  minutesAgo,
  noCallsToday,
  noneBody,
  numberPendingShown,
  numberToAdd,
  phonesWith,
  pickBody,
  saveBookingSource,
  sourceRows,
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

test("noCallsToday: true only with no call of mine today and none of a colleague with the patient", () => {
  const none = { lastReceived: null, lastMade: null, today: [] };
  assert.equal(noCallsToday(calls(none)), true);
  assert.equal(noCallsToday(calls()), false);
  assert.equal(noCallsToday(calls({ ...none, colleagues: [ofAna] })), false);
});

test("noCallsToday: a call in progress counts, so the question is asked", () => {
  assert.equal(noCallsToday(calls({ current: live, lastReceived: null, lastMade: null, today: [] })), false);
});

// The window: one list (cmr-be docs/specs/booking-call-picker.md §5).
const at = (hhmm: string) => `2026-12-30T${hhmm}:00.000Z`;
const mine = (callId: string, hhmm: string, over: Partial<MyCall> = {}): MyCall => ({
  callId,
  number: `+1787555${callId.padStart(4, "0")}`,
  direction: "entrante",
  answeredAt: at(hhmm),
  isPatientNumber: false,
  ...over,
});
const many = ["9", "8", "7", "6", "5", "4", "3"].map((id) => mine(id, `1${id}:00`));
const ofAna = { ...mine("2", "12:00", { isPatientNumber: true }), answeredBy: "Ana" };

test("sourceRows: the call in progress on top, then mine and my colleagues' by time, newest first", () => {
  const rows = sourceRows(calls({ current: live, today: [mine("3", "13:00"), mine("1", "11:00")], colleagues: [ofAna] }));
  assert.deepEqual(rows.map((r) => [r.value, r.kind, r.live, r.answeredBy]), [
    ["current", "current", true, null],
    ["call:3", "mine", false, null],
    ["call:2", "colleague", false, "Ana"],
    ["call:1", "mine", false, null],
  ]);
});

test("sourceRows: a call just ended shows when it ended, not «en curso»", () => {
  const [row] = sourceRows(calls({ current: { ...live, endedAt: at("15:05") }, today: [] }));
  assert.equal(row.live, false);
  assert.equal(row.at, at("15:05"));
});

test("sourceRows: an answer without `colleagues` (older API) still lists my calls", () => {
  assert.equal(sourceRows(calls({ today: [mine("1", "11:00")] })).length, 1);
});

test("firstRows: the five newest", () => {
  assert.deepEqual(firstRows(sourceRows(calls({ today: many }))).map((r) => r.callId), ["9", "8", "7", "6", "5"]);
});

test("firstRows: the patient's call is always among them, in its place", () => {
  const rows = firstRows(sourceRows(calls({ today: many, colleagues: [ofAna] })));
  assert.deepEqual(rows.map((r) => r.callId), ["9", "8", "7", "6", "2"]);
});

test("firstRows: more than five of the patient all show", () => {
  const theirs = many.map((c) => ({ ...c, isPatientNumber: true }));
  assert.equal(firstRows(sourceRows(calls({ today: theirs }))).length, 7);
});

test("minutesAgo: under an hour in minutes, then the time of day; never negative", () => {
  const now = Date.parse(at("15:00"));
  assert.equal(minutesAgo(at("14:57"), now), 3);
  assert.equal(minutesAgo(at("14:01"), now), 59);
  assert.equal(minutesAgo(at("14:00"), now), null);
  assert.equal(minutesAgo(at("15:01"), now), 0);
});

test("pickBody: each line maps to its choice and call", () => {
  const c = calls({ current: live, colleagues: [ofAna] });
  assert.deepEqual(pickBody("current", c), { callId: null, choice: "current" });
  assert.deepEqual(pickBody("call:in1", c), { callId: "in1", choice: "last_received" });
  assert.deepEqual(pickBody("call:out1", c), { callId: "out1", choice: "last_made" });
  assert.deepEqual(pickBody("call:in0", c), { callId: "in0", choice: "other_today" });
  assert.deepEqual(pickBody("call:2", c), { callId: "2", choice: "colleague" });
  assert.deepEqual(pickBody(NOT_LISTED, c), { callId: null, choice: "not_listed" });
});

test("pickBody: nothing chosen, or a line that is not listed, saves nothing", () => {
  assert.equal(pickBody(null, calls()), null);
  assert.equal(pickBody("current", calls()), null);
  assert.equal(pickBody("call:nope", calls()), null);
});

test("noneBody: a reason is needed, and «Otro» needs its text", () => {
  assert.equal(noneBody(null, ""), null);
  assert.deepEqual(noneBody("whatsapp", "left over"), { callId: null, choice: "none", reason: "whatsapp" });
  assert.equal(noneBody("other", "  "), null);
  assert.deepEqual(noneBody("other", " e-mail "), { callId: null, choice: "none", reason: "other", reasonNote: "e-mail" });
});

test("numberToAdd: only a known number that is not the patient's", () => {
  const [unknown] = sourceRows(calls({ today: [mine("1", "11:00")] }));
  assert.equal(numberToAdd(unknown), "+17875550001");
  assert.equal(numberToAdd({ ...unknown, isPatientNumber: true }), null);
  assert.equal(numberToAdd({ ...unknown, number: null }), null);
  assert.equal(numberToAdd(null), null);
});

test("phonesWith: adds the number last and leaves the others and the primary as they are", () => {
  const home = { id: "x", number: "+17875551111", label: "home" as const, whatsapp: true, primary: true };
  assert.deepEqual(phonesWith([home], "+17875552222"), [
    { number: "+17875551111", label: "home", whatsapp: true, primary: true },
    { number: "+17875552222", label: null, whatsapp: false, primary: false },
  ]);
  assert.equal(phonesWith([home], "+17875551111"), null);
  assert.equal(phonesWith([], "+17875552222")?.[0].primary, true);
});
