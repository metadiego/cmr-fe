import { test } from "node:test";
import assert from "node:assert/strict";

import { identityAnswersMoving, joinWithAnd, recordLabel } from "./patient-merge-words.ts";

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
  assert.equal(recordLabel({ name: "Evaristo Schettini", medicalRecordNumber: "16292" }), "#16292");
});
test("recordLabel: no record → falls back to the name", () => {
  assert.equal(recordLabel({ name: "Evaristo Schettini", medicalRecordNumber: null }), "Evaristo Schettini");
});

test("identityAnswersMoving: nothing to say when no answer moves or drops, or an older BE leaves it out", () => {
  assert.equal(identityAnswersMoving(undefined), null);
  assert.equal(identityAnswersMoving({ moved: 0, dropped: 0 }), null);
});
test("identityAnswersMoving: the counts when there are any", () => {
  assert.deepEqual(identityAnswersMoving({ moved: 2, dropped: 0 }), { moved: 2, dropped: 0 });
  assert.deepEqual(identityAnswersMoving({ moved: 0, dropped: 1 }), { moved: 0, dropped: 1 });
});
