import { test } from "node:test";
import assert from "node:assert/strict";

import { normalize, suggestEhrRoleId } from "./ehr-role-suggestion.ts";
import type { EhrRole } from "../api/ehr-integration.ts";

function role(name: string, id = name.toLowerCase()): EhrRole {
  return { id, name, description: null, isSystem: true };
}

test("normalize: strips accents and lowercases", () => {
  assert.equal(normalize("Médico"), "medico");
  assert.equal(normalize("ENFERMERA"), "enfermera");
  assert.equal(normalize("  Técnico  "), "tecnico");
});

test("the doctor function suggests Doctor when that role exists in the live list", () => {
  const roles = [role("Doctor"), role("Nurse"), role("waldemar")];
  assert.equal(suggestEhrRoleId(["doctor"], roles), "doctor");
});

test("the EHR role name is compared normalized (case and accents)", () => {
  const roles = [role("NURSE", "n1")];
  assert.equal(suggestEhrRoleId(["nurse"], roles), "n1");
});

test("technician is deliberately ambiguous (Therapist or Staff): never pre-marks", () => {
  const roles = [role("Therapist"), role("Staff")];
  assert.equal(suggestEhrRoleId(["technician"], roles), null);
});

test("functions with no EHR meaning (services, front desk) are ignored", () => {
  const roles = [role("Doctor"), role("Nurse")];
  assert.equal(suggestEhrRoleId(["service-laser", "front_desk", "nurse"], roles), "nurse");
});

test("two functions that each name a different EHR role: null, the person chooses", () => {
  const roles = [role("Doctor"), role("Nurse")];
  assert.equal(suggestEhrRoleId(["doctor", "nurse"], roles), null);
});

test("no exact match in the live role list: null, never a guess", () => {
  // "doctor" maps to "Doctor", but this center's EHR doesn't have that role today.
  const roles = [role("waldemar"), role("Admin")];
  assert.equal(suggestEhrRoleId(["doctor"], roles), null);
});

test("no function with an EHR meaning: null", () => {
  const roles = [role("Doctor"), role("Nurse")];
  assert.equal(suggestEhrRoleId(["front_desk"], roles), null);
});

test("no functions loaded or none held: null", () => {
  assert.equal(suggestEhrRoleId(null, [role("Doctor")]), null);
  assert.equal(suggestEhrRoleId(undefined, [role("Doctor")]), null);
  assert.equal(suggestEhrRoleId([], [role("Doctor")]), null);
});
