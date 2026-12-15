import { test } from "node:test";
import assert from "node:assert/strict";

import {
  PATIENT_FORM_FIELDS,
  isPatientFormField,
  patientFormBlock,
  patientFormMissing,
  patientFormRequires,
  requiredFieldsRefused,
} from "./patient-form-missing.ts";
import { ApiError } from "../api/types.ts";
import { addRow, rowsFromPhones, updateRow, type PhoneRow } from "../patients/phone-list.ts";

const onePhone = rowsFromPhones([{ number: "+17875551234", label: null, whatsapp: false, primary: true }]);
const noPhone = rowsFromPhones(undefined);
const full: Record<string, string | PhoneRow[]> = {
  nombres: "Ana",
  apellidos: "Rivera",
  idType: "drivers_license",
  docId: "123",
  sexo: "femenino",
  fechaNacimiento: "1980-05-01",
  nacionalidad: "PR",
  phones: onePhone,
  email: "a@b.co",
  zipcode: "00961",
  direccion: "Calle 1",
  record: "R1",
  aseguradora: "Triple S",
  medicoId: "doc-1",
};
const everything = [...PATIENT_FORM_FIELDS];

test("patientFormMissing: blank first name → listed even when the config requires nothing", () => {
  assert.deepEqual(patientFormMissing({ form: { ...full, nombres: "  " }, required: [], clinicMissing: false }), [
    "nombres",
  ]);
});
for (const f of PATIENT_FORM_FIELDS) {
  test(`patientFormMissing: required ${f} blank → listed`, () => {
    const blank = f === "phones" ? noPhone : " ";
    assert.deepEqual(patientFormMissing({ form: { ...full, [f]: blank }, required: everything, clinicMissing: false }), [f]);
  });
}
test("patientFormMissing: a blank field the config does not require is not listed", () => {
  assert.deepEqual(patientFormMissing({ form: { ...full, docId: "" }, required: ["apellidos"], clinicMissing: false }), []);
});
test("patientFormMissing: unknown config fields are ignored", () => {
  assert.deepEqual(patientFormMissing({ form: full, required: ["notAField"], clinicMissing: false }), []);
});
test("patientFormMissing: clinic picker empty → clinic listed first", () => {
  assert.deepEqual(patientFormMissing({ form: { ...full, nombres: "" }, required: [], clinicMissing: true }), [
    "clinic",
    "nombres",
  ]);
});
test("patientFormMissing: empty form → every required field in on-screen order", () => {
  assert.deepEqual(patientFormMissing({ form: {}, required: ["medicoId", "phones", "apellidos"], clinicMissing: false }), [
    "nombres",
    "apellidos",
    "phones",
    "medicoId",
  ]);
});
test("patientFormMissing: an old phone name in the config asks for one number (phones)", () => {
  for (const old of ["telefono", "telCasa", "telOficina", "whatsapp"]) {
    assert.deepEqual(patientFormMissing({ form: { ...full, phones: noPhone }, required: [old], clinicMissing: false }), ["phones"]);
    assert.deepEqual(patientFormMissing({ form: full, required: [old], clinicMissing: false }), []);
  }
});
test("patientFormMissing: phones required, a blank row next to a filled one → not missing", () => {
  assert.deepEqual(patientFormMissing({ form: { ...full, phones: addRow(onePhone) }, required: ["phones"], clinicMissing: false }), []);
});
test("patientFormMissing: all present → []", () => {
  assert.deepEqual(patientFormMissing({ form: full, required: everything, clinicMissing: false }), []);
});

const ok = { clinicsLoading: false, birthDate: "1980-05-01", today: "2026-11-16", duplicateRecord: false, checkingRecord: false };
test("patientFormBlock: nothing wrong → null (blank or today's birth date included)", () => {
  assert.equal(patientFormBlock(ok), null);
  assert.equal(patientFormBlock({ ...ok, birthDate: "" }), null);
  assert.equal(patientFormBlock({ ...ok, birthDate: "2026-11-16" }), null);
});
test("patientFormBlock: each cause on its own", () => {
  assert.equal(patientFormBlock({ ...ok, clinicsLoading: true }), "clinicsLoading");
  assert.equal(patientFormBlock({ ...ok, birthDate: "2026-11-17" }), "futureBirthDate");
  assert.equal(patientFormBlock({ ...ok, duplicateRecord: true }), "duplicateRecord");
  assert.equal(patientFormBlock({ ...ok, checkingRecord: true }), "checkingRecord");
  const typing = updateRow(onePhone, onePhone[0].key, { number: "78755" });
  assert.equal(patientFormBlock({ ...ok, phones: typing }), "incompletePhone");
});
test("patientFormBlock: complete or blank phone rows block nothing", () => {
  assert.equal(patientFormBlock({ ...ok, phones: addRow(onePhone) }), null);
});

test("patientFormRequires: a field the config lists, the first name always, phones under any old name", () => {
  assert.equal(patientFormRequires("nombres", []), true);
  assert.equal(patientFormRequires("email", ["email"]), true);
  assert.equal(patientFormRequires("email", []), false);
  assert.equal(patientFormRequires("phones", ["phones"]), true);
  assert.equal(patientFormRequires("phones", ["telOficina"]), true);
  assert.equal(patientFormRequires("phones", ["email"]), false);
});

test("requiredFieldsRefused: the fields a PACIENTE_CAMPOS_OBLIGATORIOS lists, else null", () => {
  const refused = new ApiError("PACIENTE_CAMPOS_OBLIGATORIOS", "faltan", 400, undefined, "pacientes.campos_obligatorios", {
    campos: ["phones", "zipcode"],
  });
  assert.deepEqual(requiredFieldsRefused(refused), ["phones", "zipcode"]);
  assert.equal(requiredFieldsRefused(new ApiError("PACIENTE_CAMPOS_OBLIGATORIOS", "x", 400)), null);
  assert.equal(requiredFieldsRefused(new Error("x")), null);
});
test("isPatientFormField: only the fields this sheet shows", () => {
  assert.equal(isPatientFormField("phones"), true);
  assert.equal(isPatientFormField("telefono"), false);
  assert.equal(isPatientFormField("clinic"), false);
});
