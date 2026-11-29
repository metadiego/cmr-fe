import { test } from "node:test";
import assert from "node:assert/strict";

import { STAFF_FUNCTIONS, isStaffFunction, mergeFunctionLists } from "./staff-functions.ts";

const row = (id: string, name: string, worksHere?: boolean) => ({ id, name, lastName: null, worksHere });

test("the task functions mirror cmr-be TASK_FUNCTIONS", () => {
  assert.deepEqual(
    [...STAFF_FUNCTIONS],
    ["doctor", "nurse", "technician", "front_desk", "cashier", "operator", "billing", "accounting", "manager"],
  );
});

test("isStaffFunction takes task functions and service functions, not the old job words", () => {
  assert.equal(isStaffFunction("nurse"), true);
  assert.equal(isStaffFunction("service-laser"), true);
  assert.equal(isStaffFunction("enfermera"), false);
  assert.equal(isStaffFunction("service-"), false);
});

test("one list comes back exactly as the BE ordered it", () => {
  const list = [row("2", "Zoe", true), row("1", "Ana", false)];
  assert.deepEqual(mergeFunctionLists([list]), list);
});

test("several functions: one row per person, «here» if here in any list, here first, each part by name", () => {
  const frontDesk = [row("a", "Carla", true), row("b", "Beto", false)];
  const operators = [row("b", "Beto", true), row("c", "Ana", false), row("d", "Dario", false)];
  const merged = mergeFunctionLists([frontDesk, operators]);
  assert.deepEqual(
    merged.map((r) => [r.id, r.worksHere]),
    [["b", true], ["a", true], ["c", false], ["d", false]],
  );
});

test("several functions from an old BE (no mark): one row per person, by name, no section", () => {
  const merged = mergeFunctionLists([[row("b", "Beto")], [row("a", "Ana"), row("b", "Beto")]]);
  assert.deepEqual(merged.map((r) => [r.id, r.worksHere]), [["a", undefined], ["b", undefined]]);
});
