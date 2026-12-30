import { test } from "node:test";
import assert from "node:assert/strict";

import type { CallsReport, OperatorCallMeasures } from "../api/calls-report.ts";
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

test("one row per operator: new, follow-up, outbound, and the appointments of all three", () => {
  const { people } = operatorPerformance(
    report([
      ["a", "in", "new", 60, 60, 31, 33, 20],
      ["a", "in", "follow_up", 160, 150, 72, 72, 50],
      ["a", "out", "new", 45, 30, 10, 10, 3],
      ["a", "out", "follow_up", 50, 40, 14, 14, 5],
    ]),
    TOTAL,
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
      appointments: 129,
      arrived: 78,
    },
  ]);
});

test("the appointments of the three blocks add up to the appointments created", () => {
  // Two people booked in one call: 1 call with an appointment, 2 appointments. The rate stays one of calls.
  const { people } = operatorPerformance(report([["a", "in", "new", 20, 20, 1, 2], ["a", "out", "new", 20, 20, 3, 4]]), TOTAL, true);
  const [p] = people;
  assert.equal(p.newCallers.appointments + p.followUps.appointments + p.outbound.appointments, p.appointments);
  assert.equal(p.newCallers.rate, 5);
});

test("no percentage out of too few calls", () => {
  const { people } = operatorPerformance(report([["a", "in", "new", 9, 9, 9]]), TOTAL, true);
  assert.equal(people[0].newCallers.rate, null);
  assert.equal(people[0].followUps.rate, null);
});

test("who may rank people sees most appointments first, anyone else by name; no known person last", () => {
  const rows = report([
    [null, "in", "new", 50, 50, 40],
    ["a", "in", "new", 20, 20, 1],
    ["b", "in", "new", 20, 20, 9],
  ]);
  const names = (canRank: boolean) => operatorPerformance(rows, TOTAL, canRank).people.map((p) => p.name);
  assert.deepEqual(names(true), ["Bea", "Ana", null]);
  assert.deepEqual(names(false), ["Ana", "Bea", null]);
});

test("someone who only missed calls has no row", () => {
  const { people } = operatorPerformance(report([["a", "in", "new", 5, 0, 0], ["b", "out", "new", 5, 0, 0]]), TOTAL, true);
  assert.deepEqual(people.map((p) => p.name), ["Bea"]);
});

test("the total is the report without operators (a transferred call is in two rows), and only for several people", () => {
  const two = report([["a", "in", "new", 20, 20, 0], ["b", "in", "new", 20, 20, 10]]);
  assert.equal(operatorPerformance(two, TOTAL, true).total?.inboundAnswered, 20);
  assert.equal(operatorPerformance(report([["a", "in", "new", 20, 20, 10]]), TOTAL, true).total, null);
});

test("the CSV has the same columns for people and total", () => {
  const two = report([["a", "in", "new", 20, 20, 0], [null, "in", "new", 20, 20, 10]]);
  const csv = performanceCsv(operatorPerformance(two, TOTAL, true), (k) => k);
  assert.equal(csv.length, 4);
  assert.ok(csv.every((r) => r.length === csv[0].length));
  assert.deepEqual(csv.map((r) => r[0]), ["col.operator", "Ana", "unknownPerson", "total"]);
});
