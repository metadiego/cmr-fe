import { test } from "node:test";
import assert from "node:assert/strict";

import { appointmentTypeBody, appointmentTypeToForm, durationValid, normalizeSlug, EMPTY_APPOINTMENT_TYPE_FORM } from "./appointment-type-form.ts";

const type = { slug: "medica", name: "Médica", requiresDoctor: true, isMedicalConsultation: false, color: "#ff0000", durationMinutes: 20, code: null, active: true };

test("appointmentTypeToForm: maps a type and an empty form for a new one", () => {
  assert.deepEqual(appointmentTypeToForm(null), EMPTY_APPOINTMENT_TYPE_FORM);
  const f = appointmentTypeToForm(type);
  assert.equal(f.duration, "20");
  assert.equal(f.code, "");
  assert.equal(f.isMedicalConsultation, false);
});

test("appointmentTypeBody: slug only on create, active only on edit, empty code is null", () => {
  const f = { ...appointmentTypeToForm(type), name: "  Médica  " };
  const edit = appointmentTypeBody(f, true);
  assert.equal("slug" in edit, false);
  assert.equal(edit.active, true);
  assert.equal(edit.name, "Médica");
  assert.equal(edit.code, null);
  assert.equal(edit.isMedicalConsultation, false);
  const create = appointmentTypeBody({ ...f, slug: "nueva" }, false);
  assert.equal(create.slug, "nueva");
  assert.equal("active" in create, false);
  assert.equal(create.durationMinutes, 20);
});

test("durationValid and normalizeSlug", () => {
  assert.equal(durationValid("30"), true);
  assert.equal(durationValid("0"), false);
  assert.equal(durationValid("2.5"), false);
  assert.equal(durationValid(""), false);
  assert.equal(normalizeSlug("Control Post-Op"), "control_post_op");
});
