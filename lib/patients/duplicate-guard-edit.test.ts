import { test } from "node:test"
import assert from "node:assert/strict"

import type { DuplicateMatch } from "../api/patient-duplicates.ts"
import { saveBlock } from "./duplicate-guard.ts"

// Editing a patient whose own chart is in another center (owner, 23-dic-2026;
// docs/specs/traslado-posible-misma-persona-handoff-fe.md).
const there = (over: Partial<DuplicateMatch> = {}): DuplicateMatch => ({
  id: "b",
  firstName: "ANA",
  lastName: "TEST",
  medicalRecordNumber: null,
  dateOfBirth: null,
  phoneLast4: "0101",
  rule: "same-person",
  strength: "exact",
  centerId: "center-there",
  centerName: "CMR There",
  otherCenter: true,
  ...over,
})

test("the patient's own chart in another center does not hold the save of an edit", () => {
  assert.equal(saveBlock(null, [there({ allowsEdit: true })]), null)
})

test("any other block stays, and so does a match that does not allow the edit", () => {
  const own = there({ allowsEdit: true })
  assert.equal(saveBlock("needsChoice", [own]), "needsChoice")
  assert.equal(saveBlock(null, [own, there({ id: "c", allowsEdit: false })]), "elsewhere")
})

test("an older BE sends no allowsEdit: it still blocks", () => {
  assert.equal(saveBlock(null, [there()]), "elsewhere")
})
