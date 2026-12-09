import { test } from "node:test";
import assert from "node:assert/strict";

import { currentByName, groupOfRow, isOthers, isSavedName, missingCurrent, optionOfStaffRow, splitHereOthers } from "./works-here.ts";

test("board options: the section splits before the first `others` option, order kept", () => {
  const opts = [
    { value: "a", label: "Ana", group: "here" as const },
    { value: "b", label: "Beto", group: "here" as const },
    { value: "c", label: "Carla", group: "others" as const },
    { value: "d", label: "Dario", group: "others" as const },
  ];
  const { here, others } = splitHereOthers(opts);
  assert.deepEqual(here.map((o) => o.value), ["a", "b"]);
  assert.deepEqual(others.map((o) => o.value), ["c", "d"]);
});

test("REST rows: the section splits before the first `worksHere: false` row", () => {
  const rows = [
    { id: "1", worksHere: true },
    { id: "2", worksHere: false },
  ];
  const { here, others } = splitHereOthers(rows);
  assert.deepEqual(here.map((r) => r.id), ["1"]);
  assert.deepEqual(others.map((r) => r.id), ["2"]);
});

test("never reorders: a `here` row after the first `others` stays where the BE put it", () => {
  const rows = [{ id: "1", worksHere: false }, { id: "2", worksHere: true }];
  const { here, others } = splitHereOthers(rows);
  assert.deepEqual(here, []);
  assert.deepEqual(others.map((r) => r.id), ["1", "2"]);
});

test("an old BE (no field) gets no section: everything is above, nothing below", () => {
  const rows: Array<{ id: string; worksHere?: boolean }> = [{ id: "1" }, { id: "2" }];
  const { here, others } = splitHereOthers(rows);
  assert.deepEqual(here.map((r) => r.id), ["1", "2"]);
  assert.deepEqual(others, []);
});

test("everyone works here: no `others` section", () => {
  const { others } = splitHereOthers([{ worksHere: true }, { group: "here" }]);
  assert.deepEqual(others, []);
});

test("isOthers reads either shape; null and missing are not `others`", () => {
  assert.equal(isOthers({ group: "others" }), true);
  assert.equal(isOthers({ worksHere: false }), true);
  assert.equal(isOthers({ group: "here" }), false);
  assert.equal(isOthers({ worksHere: true }), false);
  assert.equal(isOthers({ worksHere: null }), false);
  assert.equal(isOthers({}), false);
});

test("groupOfRow turns a REST row's mark into a board option's, absent stays absent", () => {
  assert.equal(groupOfRow(true), "here");
  assert.equal(groupOfRow(false), "others");
  assert.equal(groupOfRow(undefined), undefined);
  assert.equal(groupOfRow(null), undefined);
});

test("optionOfStaffRow keeps the row's section and builds the full name", () => {
  assert.deepEqual(optionOfStaffRow({ id: "1", name: "Ana", lastName: "Ruiz", worksHere: false }), {
    value: "1",
    label: "Ana Ruiz",
    group: "others",
  });
  assert.deepEqual(optionOfStaffRow({ id: "2", name: "Beto", lastName: null }), { value: "2", label: "Beto" });
});

test("missingCurrent: a saved value not among the options is still shown; listed or empty adds nothing", () => {
  const cur = { value: "mirna", label: "Mirna de Arciles" };
  assert.deepEqual(missingCurrent(["ana", "luis"], cur), cur);
  assert.equal(missingCurrent(["ana", "mirna"], cur), null);
  assert.equal(missingCurrent(["ana"], { value: "", label: "x" }), null);
  assert.equal(missingCurrent(["ana"], null), null);
});

test("currentByName: a board cell's saved name is the matching option, or a synthetic value that still shows it", () => {
  const ops = [{ value: "a1", label: "Ana Ruiz" }];
  assert.deepEqual(currentByName(ops, "Ana Ruiz"), { value: "a1", label: "Ana Ruiz" });
  assert.deepEqual(currentByName(ops, "a1"), { value: "a1", label: "Ana Ruiz" });
  const gone = currentByName(ops, "Mirna de Arciles");
  assert.equal(gone?.label, "Mirna de Arciles");
  assert.ok(gone && isSavedName(gone.value));
  assert.equal(currentByName(ops, ""), null);
  assert.ok(!isSavedName("a1"));
});
