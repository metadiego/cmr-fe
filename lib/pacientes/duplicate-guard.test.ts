import { test } from "node:test";
import assert from "node:assert/strict";

import { duplicateCheckInput, duplicateConflict, matchName } from "./duplicate-guard.ts";

const m = { id: "a", firstName: "EDWIN", lastName: "RAMOS  ROMAN", medicalRecordNumber: "643", dateOfBirth: "1969-03-31", phoneLast4: "9912", rule: "warn-name" };

test("each of the three 409 codes maps to its step, with the BE's labelKey and matches", () => {
  const c = duplicateConflict({ code: "PATIENT_POSSIBLE_DUPLICATE", labelKey: "patients.duplicate.possible", data: { matches: [m], total: 6 } });
  assert.deepEqual(c, { kind: "possible", labelKey: "patients.duplicate.possible", matches: [m], total: 6 });
  assert.equal(duplicateConflict({ code: "PATIENT_DUPLICATE", data: { matches: [m] } })?.kind, "refused");
  assert.equal(duplicateConflict({ code: "PATIENT_NEEDS_FAMILY_LINK", data: { matches: [m] } })?.labelKey, "patients.duplicate.needs_family_link");
});

test("any other error is not a duplicate conflict", () => {
  assert.equal(duplicateConflict({ code: "VALIDATION_ERROR" }), null);
  assert.equal(duplicateConflict(null), null);
});

test("the live check needs a name, and sends only what is filled", () => {
  assert.equal(duplicateCheckInput({ firstName: " ", phone: "787" }), null);
  assert.deepEqual(duplicateCheckInput({ firstName: " Edwin ", lastName: "Ramos", phone: "", whatsapp: "787" }), {
    firstName: "Edwin", lastName: "Ramos", dateOfBirth: undefined, sex: undefined, phone: undefined, whatsapp: "787",
  });
});

test("a match's name collapses legacy double spaces", () => {
  assert.equal(matchName(m), "EDWIN RAMOS ROMAN");
  assert.equal(matchName({ firstName: null, lastName: null }), "—");
});

test("after a save (cmr-be #865), duplicateWarnings with matches is a notice; none or empty is nothing", async () => {
  const { savedDuplicateWarnings } = await import("./duplicate-guard.ts");
  assert.deepEqual(savedDuplicateWarnings({ id: "n", duplicateWarnings: { matches: [m], total: 3 } }), { matches: [m], total: 3 });
  assert.equal(savedDuplicateWarnings({ id: "n", duplicateWarnings: { matches: [], total: 0 } }), null);
  assert.equal(savedDuplicateWarnings({ id: "n" }), null);
});

test("savedDuplicateWarnings puts a same-person match first", async () => {
  const { savedDuplicateWarnings } = await import("./duplicate-guard.ts");
  const m = (id: string, rule: string) => ({ id, rule }) as never;
  const r = savedDuplicateWarnings({ duplicateWarnings: { matches: [m("a", "warn-name"), m("b", "same-person")], total: 2 } });
  assert.deepEqual(r?.matches.map((x: { id: string }) => x.id), ["b", "a"]);
});
