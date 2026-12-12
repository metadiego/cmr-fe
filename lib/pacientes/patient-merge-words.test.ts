import { test } from "node:test";
import assert from "node:assert/strict";

import { joinWithAnd, recordLabel } from "./patient-merge-words.ts";

test("joinWithAnd: one part → itself, no joiner", () => {
  assert.equal(joinWithAnd(["2 citas"], "y"), "2 citas");
});
test("joinWithAnd: two parts → joined by the and-word, no comma", () => {
  assert.equal(joinWithAnd(["2 citas", "3 facturas"], "y"), "2 citas y 3 facturas");
});
test("joinWithAnd: three or more parts → commas, and-word only before the last", () => {
  assert.equal(joinWithAnd(["2 citas", "3 facturas", "1 sesión"], "y"), "2 citas, 3 facturas y 1 sesión");
});
test("joinWithAnd: empty list → empty string", () => {
  assert.equal(joinWithAnd([], "y"), "");
});

test("recordLabel: a record number wins over the name", () => {
  assert.equal(recordLabel({ name: "Evaristo Schettini", record: "16292" }), "#16292");
});
test("recordLabel: no record → falls back to the name", () => {
  assert.equal(recordLabel({ name: "Evaristo Schettini", record: null }), "Evaristo Schettini");
});
