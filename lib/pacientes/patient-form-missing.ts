// Checks for the patient create/edit sheet (components/clientes/paciente-form-sheet.tsx).
// The first name is always required; every other field only when the clinic's patient-intake config
// lists it (GET config, never hardcoded). The clinic picker counts only where the sheet shows it.

import { ApiError } from "../api/types.ts";
import { hasPhone, incompleteRows, type PhoneRow } from "../patients/phone-list.ts";

/** The sheet's fields in on-screen order (the clinic picker, when shown, comes first). */
export const PATIENT_FORM_FIELDS = [
  "nombres",
  "apellidos",
  "idType",
  "docId",
  "sexo",
  "fechaNacimiento",
  "nacionalidad",
  "phones",
  "email",
  "zipcode",
  "direccion",
  "record",
  "aseguradora",
  "medicoId",
] as const;

export type PatientFormField = "clinic" | (typeof PATIENT_FORM_FIELDS)[number];

// The four old phone names a center's config may still carry (cmr-be reads and stores them as
// `phones` until callcenter-redesign PR 2): any of them asks for at least one number.
const OLD_PHONE_FIELDS = ["telefono", "telCasa", "telOficina", "whatsapp"];

const filled = (v: unknown) => (Array.isArray(v) ? hasPhone(v as PhoneRow[]) : !!String(v ?? "").trim());

/** A field this sheet shows (a center's config may name others). */
export function isPatientFormField(name: string): name is (typeof PATIENT_FORM_FIELDS)[number] {
  return (PATIENT_FORM_FIELDS as readonly string[]).includes(name);
}

/** The fields a save's `PACIENTE_CAMPOS_OBLIGATORIOS` lists as missing, else null. */
export function requiredFieldsRefused(err: unknown): string[] | null {
  if (!(err instanceof ApiError) || err.code !== "PACIENTE_CAMPOS_OBLIGATORIOS") return null;
  const campos = err.data?.campos;
  return Array.isArray(campos) ? campos.map(String) : null;
}

/** Whether the sheet asks for this field: the first name always, else when the config lists it. */
export function patientFormRequires(field: PatientFormField, required: readonly string[]): boolean {
  if (field === "nombres" || required.includes(field)) return true;
  return field === "phones" && required.some((r) => OLD_PHONE_FIELDS.includes(r));
}

/** Required fields still blank (after trim), in on-screen order. */
export function patientFormMissing(s: {
  /** Text fields as typed; `phones` as the form's rows. */
  form: Readonly<Record<string, string | readonly PhoneRow[]>>;
  /** Fields the clinic's config requires (anything the sheet does not capture is ignored). */
  required: readonly string[];
  /** The clinic picker is shown and nothing is picked. */
  clinicMissing: boolean;
}): PatientFormField[] {
  const out: PatientFormField[] = s.clinicMissing ? ["clinic"] : [];
  for (const f of PATIENT_FORM_FIELDS) {
    if (patientFormRequires(f, s.required) && !filled(s.form[f])) out.push(f);
  }
  return out;
}

export type PatientFormBlock =
  | "clinicsLoading"
  | "futureBirthDate"
  | "incompletePhone"
  | "duplicateRecord"
  | "checkingRecord";

/** Why the sheet cannot be saved although nothing is missing (first cause wins); null when it can. */
export function patientFormBlock(s: {
  /** Create with no clinic resolved and no picker shown (the clinic list has not loaded yet). */
  clinicsLoading: boolean;
  birthDate: string;
  /** The phone rows: a North American number with some digits but not ten is not a phone yet. */
  phones?: readonly PhoneRow[];
  /** Today, YYYY-MM-DD (Puerto Rico). */
  today: string;
  /** The record number already belongs to another patient. */
  duplicateRecord: boolean;
  /** The live duplicate check for the record number has not answered yet. */
  checkingRecord: boolean;
}): PatientFormBlock | null {
  if (s.clinicsLoading) return "clinicsLoading";
  if (s.birthDate && s.birthDate > s.today) return "futureBirthDate";
  if (s.phones && incompleteRows(s.phones).length) return "incompletePhone";
  if (s.duplicateRecord) return "duplicateRecord";
  if (s.checkingRecord) return "checkingRecord";
  return null;
}
