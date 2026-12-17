import type { AppointmentTypeBody } from "../api/citas.ts";

// Pure form logic for the appointment-type editor (Configuración → Call center → Tipos de cita).
export type AppointmentTypeForm = {
  slug: string;
  name: string;
  requiresDoctor: boolean;
  isMedicalConsultation: boolean;
  color: string;
  duration: string;
  code: string;
  active: boolean;
};

export const EMPTY_APPOINTMENT_TYPE_FORM: AppointmentTypeForm = {
  slug: "",
  name: "",
  requiresDoctor: true,
  isMedicalConsultation: true,
  color: "#3b82f6",
  duration: "30",
  code: "",
  active: true,
};

type Source = {
  slug: string;
  name: string;
  requiresDoctor: boolean;
  isMedicalConsultation: boolean;
  color: string;
  durationMinutes: number;
  code: string | null;
  active: boolean;
};

export function appointmentTypeToForm(t: Source | null): AppointmentTypeForm {
  if (!t) return EMPTY_APPOINTMENT_TYPE_FORM;
  return {
    slug: t.slug,
    name: t.name,
    requiresDoctor: t.requiresDoctor,
    isMedicalConsultation: t.isMedicalConsultation,
    color: t.color || EMPTY_APPOINTMENT_TYPE_FORM.color,
    duration: String(t.durationMinutes ?? ""),
    code: t.code ?? "",
    active: t.active,
  };
}

/** A slug as the BE stores them: lowercase letters, digits and underscores. */
export function normalizeSlug(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9_]+/g, "_");
}

/** Duration must be a whole number of minutes, 1..600. */
export function durationValid(v: string): boolean {
  if (!/^\d+$/.test(v.trim())) return false;
  const n = Number(v);
  return n >= 1 && n <= 600;
}

/** The body to send. `slug` only on create (it never changes afterwards); `active` only on edit
 *  (a new type is born active). */
export function appointmentTypeBody(f: AppointmentTypeForm, isEdit: boolean): AppointmentTypeBody {
  return {
    ...(isEdit ? { active: f.active } : { slug: f.slug.trim() }),
    name: f.name.trim(),
    requiresDoctor: f.requiresDoctor,
    isMedicalConsultation: f.isMedicalConsultation,
    color: f.color,
    durationMinutes: Number(f.duration),
    code: f.code.trim() || null,
  };
}
