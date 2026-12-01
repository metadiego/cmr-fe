import { ApiError } from "./types.ts";

// Hard blocks on booking/rescheduling an appointment (cmr-be #696/#697, handoff
// .personal/handoff-citas-en-curso-y-fecha-pasada.md): the visit is already live, or the date is past.
// Shown inline in the booking/reschedule form — never a generic toast.
const BLOCKING_CODES = new Set(["VISIT_IN_PROGRESS", "APPOINTMENT_DATE_IN_PAST"]);

export function citaBlockingCode(err: unknown): string | null {
  return err instanceof ApiError && BLOCKING_CODES.has(err.code) ? err.code : null;
}

// The "staff absence" agenda rule (cmr-be #795, handoff
// .personal/handoff-regla-ausencia-del-medico.md): blocking (400 APPOINTMENT_STAFF_ABSENT) or an
// advisory (meta.advertencias), same shape either way — `from`/`to` are the absence's hours (HH:mm),
// both null meaning the whole day. Two keys, not one with an interpolated "todo el día", so a null
// `from`/`to` never gets dropped into the sentence literally.
export function staffAbsentLabel(
  data: Record<string, unknown>,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const from = typeof data.from === "string" ? data.from : null;
  const to = typeof data.to === "string" ? data.to : null;
  if (from == null && to == null) return t("citas.staffAbsentAllDay");
  return t("citas.staffAbsent", { from: from ?? "", to: to ?? "" });
}
