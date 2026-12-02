// Which centers the patient list shows (lib/pacientes/center-scope.ts). Run: `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { patientCenterName, patientRecordHref } from "./center-scope.ts";

test("a record opens by id alone, from any clinic the person can read", () => {
  assert.equal(patientRecordHref({ id: "p1" }), "/patients/p1");
});

const names = new Map([["bay", "CMR Bayamon"]]);
const nameOf = (id: string) => names.get(id);

test("patientCenterName: the row's own name wins", () => {
  assert.equal(patientCenterName({ clinicId: "bay", clinicName: "CMR Bayamón" }, nameOf), "CMR Bayamón");
});

test("patientCenterName: else the person's center list, else empty", () => {
  assert.equal(patientCenterName({ clinicId: "bay", clinicName: null }, nameOf), "CMR Bayamon");
  assert.equal(patientCenterName({ clinicId: "other" }, nameOf), "");
  assert.equal(patientCenterName({}, nameOf), "");
});
