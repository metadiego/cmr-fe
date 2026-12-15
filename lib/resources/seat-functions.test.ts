import { test } from "node:test";
import assert from "node:assert/strict";

import { NO_PERSON, SEAT_FUNCTIONS, effectiveSeatFunction, fromSeatChoice, toSeatChoice } from "./seat-functions.ts";

test("the seat functions are the three task functions cmr-be accepts on a resource or a line", () => {
  assert.deepEqual([...SEAT_FUNCTIONS], ["technician", "nurse", "doctor"]);
});

test("null (needs no person, or inherits) is the select's own choice, and back", () => {
  assert.equal(toSeatChoice(null), NO_PERSON);
  assert.equal(toSeatChoice(undefined), NO_PERSON);
  assert.equal(toSeatChoice(""), NO_PERSON);
  assert.equal(toSeatChoice("nurse"), "nurse");
  assert.equal(fromSeatChoice(NO_PERSON), null);
  assert.equal(fromSeatChoice("doctor"), "doctor");
});

test("a value the select does not offer stays as it is (never turned into «no person» in silence)", () => {
  assert.equal(toSeatChoice("tecnico"), "tecnico");
});

test("a line's function: its own, else the resource's, else none", () => {
  assert.equal(effectiveSeatFunction("nurse", "technician"), "nurse");
  assert.equal(effectiveSeatFunction(null, "technician"), "technician");
  assert.equal(effectiveSeatFunction("", "technician"), "technician");
  assert.equal(effectiveSeatFunction(null, null), null);
});
