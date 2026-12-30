import { test } from "node:test";
import assert from "node:assert/strict";

import type { BookingOriginMeasures, CallsReport, OperatorCallMeasures } from "../api/calls-report.ts";
import { operatorPerformance, performanceCsv } from "./operator-performance.ts";

type Row = [operator: string | null, direction: string, callerType: string, calls: number, answered: number, booked: number, bookings?: number, arrived?: number];
const NAMES: Record<string, string> = { a: "Ana", b: "Bea", c: "Carla" };

const report = (rows: Row[], cutByOperator = true): CallsReport<OperatorCallMeasures> => ({
  from: "2026-12-01",
  to: "2026-12-29",
  by: [],
  minCallsForRate: 10,
  rows: rows.map(([operator, direction, callerType, calls, answered, booked, bookings = booked, arrived = 0]) => ({
    group: { ...(cutByOperator && { operator }), direction, callerType },
    labels: { operator: operator ? NAMES[operator] : null },
    calls,
    answered,
    operatorWithBooking: booked,
    operatorBookings: bookings,
    operatorArrived: arrived,
  })),
  total: { calls: 0, answered: 0, operatorWithBooking: 0, operatorBookings: 0, operatorArrived: 0 },
  truncated: 0,
});
const TOTAL = report([[null, "in", "new", 20, 20, 10]], false);

type Loose = [bookedBy: string | null, callOf: string, bookings: number, arrived?: number];
const origins = (rows: Loose[]): CallsReport<BookingOriginMeasures> => ({
  from: "2026-12-01",
  to: "2026-12-29",
  by: [],
  minCallsForRate: 10,
  rows: rows.map(([bookedBy, callOf, bookings, arrived = 0]) => ({
    group: { bookedBy, callOf },
    labels: { bookedBy: bookedBy ? NAMES[bookedBy] : null },
    bookings,
    arrived,
  })),
  total: { bookings: 0, arrived: 0 },
  truncated: 0,
});
const NO_LOOSE = origins([]);

test("one row per operator: new, follow-up, outbound, and the appointments of all three", () => {
  const { people } = operatorPerformance(
    report([
      ["a", "in", "new", 60, 60, 31, 33, 20],
      ["a", "in", "follow_up", 160, 150, 72, 72, 50],
      ["a", "out", "new", 45, 30, 10, 10, 3],
      ["a", "out", "follow_up", 50, 40, 14, 14, 5],
    ]),
    TOTAL,
    NO_LOOSE,
    true,
  );
  assert.deepEqual(people, [
    {
      staffId: "a",
      name: "Ana",
      inboundAnswered: 210,
      newCallers: { answered: 60, appointments: 33, rate: 51.7, arrived: 20 },
      followUps: { answered: 150, appointments: 72, rate: 48, arrived: 50 },
      outbound: { calls: 95, answered: 70, appointments: 24, rate: 34.3, arrived: 8 },
      withoutCall: 0,
      unknownSource: 0,
      appointments: 129,
      arrived: 78,
    },
  ]);
});

test("the appointments of the three blocks add up to the appointments created", () => {
  // Two people booked in one call: 1 call with an appointment, 2 appointments. The rate stays one of calls.
  const { people } = operatorPerformance(report([["a", "in", "new", 20, 20, 1, 2], ["a", "out", "new", 20, 20, 3, 4]]), TOTAL, NO_LOOSE, true);
  const [p] = people;
  assert.equal(p.newCallers.appointments + p.followUps.appointments + p.outbound.appointments, p.appointments);
  assert.equal(p.newCallers.rate, 5);
});

test("no percentage out of too few calls", () => {
  const { people } = operatorPerformance(report([["a", "in", "new", 9, 9, 9]]), TOTAL, NO_LOOSE, true);
  assert.equal(people[0].newCallers.rate, null);
  assert.equal(people[0].followUps.rate, null);
});

test("who may rank people sees most appointments first, anyone else by name; no known person last", () => {
  const rows = report([
    [null, "in", "new", 50, 50, 40],
    ["a", "in", "new", 20, 20, 1],
    ["b", "in", "new", 20, 20, 9],
  ]);
  const names = (canRank: boolean) => operatorPerformance(rows, TOTAL, NO_LOOSE, canRank).people.map((p) => p.name);
  assert.deepEqual(names(true), ["Bea", "Ana", null]);
  assert.deepEqual(names(false), ["Ana", "Bea", null]);
});

test("someone who only missed calls has no row", () => {
  const { people } = operatorPerformance(report([["a", "in", "new", 5, 0, 0], ["b", "out", "new", 5, 0, 0]]), TOTAL, NO_LOOSE, true);
  assert.deepEqual(people.map((p) => p.name), ["Bea"]);
});

test("the total is the report without operators (a transferred call is in two rows), and only for several people", () => {
  const two = report([["a", "in", "new", 20, 20, 0], ["b", "in", "new", 20, 20, 10]]);
  assert.equal(operatorPerformance(two, TOTAL, NO_LOOSE, true).total?.inboundAnswered, 20);
  assert.equal(operatorPerformance(report([["a", "in", "new", 20, 20, 10]]), TOTAL, NO_LOOSE, true).total, null);
});

test("the CSV has the same columns for people and total", () => {
  const two = report([["a", "in", "new", 20, 20, 0], [null, "in", "new", 20, 20, 10]]);
  const csv = performanceCsv(operatorPerformance(two, TOTAL, NO_LOOSE, true), (k) => k);
  assert.equal(csv.length, 4);
  assert.ok(csv.every((r) => r.length === csv[0].length));
  assert.deepEqual(csv.map((r) => r[0]), ["col.operator", "Ana", "unknownPerson", "total"]);
});

test("an unknown source is counted apart, in the row, created, arrived and the total", () => {
  const { people, total } = operatorPerformance(
    report([["a", "in", "new", 20, 20, 5, 5, 1]]),
    report([[null, "in", "new", 20, 20, 5, 5, 1]], false),
    origins([["a", "none", 2, 1], ["a", "unknown", 4, 3], ["b", "unknown", 1]]),
    true,
  );
  const [ana, bea] = people;
  assert.deepEqual([ana.withoutCall, ana.unknownSource, ana.appointments, ana.arrived], [2, 4, 11, 5]);
  assert.deepEqual([bea.name, bea.withoutCall, bea.unknownSource, bea.appointments], ["Bea", 0, 1, 1]);
  assert.deepEqual([total?.withoutCall, total?.unknownSource, total?.appointments], [2, 5, 12]);
});

// «Sin llamada» (cmr-be docs/specs/booking-call-picker.md §7).
test("without a call: everything but the person's own calls, inside created and arrived", () => {
  const calls = report([["a", "in", "new", 20, 20, 5, 6, 4]]);
  const { people } = operatorPerformance(
    calls,
    TOTAL,
    origins([["a", "own", 6, 4], ["a", "colleague", 2, 1], ["a", "assistant", 1], ["a", "none", 3, 2]]),
    true,
  );
  assert.equal(people[0].withoutCall, 6);
  assert.equal(people[0].appointments, 12);
  assert.equal(people[0].arrived, 7);
  assert.equal(people[0].newCallers.rate, 25);
});

test("someone with appointments and no calls has a row; the assistant's own appointments give none", () => {
  const { people } = operatorPerformance(
    report([["a", "in", "new", 20, 20, 5]]),
    TOTAL,
    origins([["b", "none", 9, 1], [null, "own", 40]]),
    true,
  );
  assert.deepEqual(people.map((p) => [p.name, p.appointments, p.inboundAnswered]), [["Bea", 9, 0], ["Ana", 5, 20]]);
});

test("the total adds only what came from no operator's call: a colleague's is already in the calls", () => {
  const two = report([["a", "in", "new", 20, 20, 4], ["b", "in", "new", 20, 20, 5]]);
  const whole = report([[null, "in", "new", 40, 40, 10, 10]], false);
  const { people, total } = operatorPerformance(
    two,
    whole,
    origins([["a", "colleague", 1], ["b", "none", 3, 2], ["b", "assistant", 1]]),
    true,
  );
  assert.equal(total?.withoutCall, 4);
  assert.equal(total?.appointments, 14);
  assert.equal(total?.appointments, people.reduce((s, p) => s + p.appointments, 0));
});
