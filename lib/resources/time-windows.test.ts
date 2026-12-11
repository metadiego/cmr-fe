import { test } from "node:test";
import assert from "node:assert/strict";

import {
  dayLineBlock,
  dayLineHours,
  halfHourOptions,
  timeWindowBody,
  timeWindowInvalid,
  timeWindowMissing,
  windowStations,
  type TimeWindowForm,
} from "./time-windows.ts";

const form = (p: Partial<TimeWindowForm> = {}): TimeWindowForm => ({
  name: "Almuerzo de técnicos", weekdays: [], startsAt: "11:00", endsAt: "12:00", capacity: "5", reserved: "2", maxAreas: "3", bookerCap: "", ...p,
});

test("half-hour options run from opening to closing, both included", () => {
  const o = halfHourOptions("07:00", "17:00");
  assert.equal(o[0], "07:00");
  assert.equal(o[1], "07:30");
  assert.equal(o.at(-1), "17:00");
  assert.equal(o.length, 21);
  assert.deepEqual(halfHourOptions(null, null), o);
});

test("Bayamón's windows on a 07:00–17:00 day line", () => {
  assert.deepEqual(dayLineBlock("07:00", "17:00", "11:00", "12:00"), { left: 40, width: 10 });
  assert.deepEqual(dayLineBlock("07:00", "17:00", "16:00", "17:00"), { left: 90, width: 10 });
  assert.deepEqual(dayLineBlock("07:00", "17:00", "06:00", "08:00"), { left: 0, width: 10 });
  assert.equal(dayLineHours("07:00", "17:00").length, 11);
});

test("stations split: 5 with 2 held = 3 for therapy + 2 for new; empty capacity = the resource's", () => {
  assert.deepEqual(windowStations(5, 2, 8), { total: 5, therapy: 3, held: 2 });
  assert.deepEqual(windowStations(null, 0, 8), { total: 8, therapy: 8, held: 0 });
});

test("missing: name, start and end are required, in screen order", () => {
  assert.deepEqual(timeWindowMissing(form()), []);
  assert.deepEqual(timeWindowMissing(form({ name: " ", startsAt: "", endsAt: "" })), ["name", "startsAt", "endsAt"]);
});

test("invalid: end not after start, holding more than there are, non-whole numbers", () => {
  assert.equal(timeWindowInvalid(form(), 8), null);
  assert.equal(timeWindowInvalid(form({ endsAt: "11:00" }), 8), "resources.timeWindow.badRange");
  assert.equal(timeWindowInvalid(form({ reserved: "6" }), 8), "resources.timeWindow.reservedOverCapacity");
  assert.equal(timeWindowInvalid(form({ capacity: "", reserved: "9" }), 8), "resources.timeWindow.reservedOverCapacity");
  assert.equal(timeWindowInvalid(form({ maxAreas: "2.5" }), 8), "resources.timeWindow.wholeNumbers");
  assert.equal(timeWindowInvalid(form({ maxAreas: "0" }), 8), "resources.timeWindow.wholeNumbers");
});

test("body: empty numbers are null (no limit), no days or all seven = every day", () => {
  assert.deepEqual(timeWindowBody(form({ capacity: "", maxAreas: "", reserved: "" }), "r"), {
    resourceId: "r", name: "Almuerzo de técnicos", weekdays: null, startsAt: "11:00", endsAt: "12:00",
    capacity: null, maxAreasPerPatient: null, reservedForNewPatients: 0, limitedBookerCap: null,
  });
  assert.deepEqual(timeWindowBody(form({ weekdays: [5, 1, 3] }), "r").weekdays, [1, 3, 5]);
  assert.equal(timeWindowBody(form({ weekdays: [1, 2, 3, 4, 5, 6, 7] }), "r").weekdays, null);
});

test("call-center cap: empty = no cap (null), 0 allowed, non-whole rejected", () => {
  assert.equal(timeWindowBody(form({ bookerCap: "2" }), "r").limitedBookerCap, 2);
  assert.equal(timeWindowBody(form({ bookerCap: "0" }), "r").limitedBookerCap, 0);
  assert.equal(timeWindowBody(form({ bookerCap: " " }), "r").limitedBookerCap, null);
  assert.equal(timeWindowInvalid(form({ bookerCap: "0" }), 8), null);
  assert.equal(timeWindowInvalid(form({ bookerCap: "1.5" }), 8), "resources.timeWindow.wholeNumbers");
  assert.equal(timeWindowInvalid(form({ bookerCap: "-1" }), 8), "resources.timeWindow.wholeNumbers");
});
