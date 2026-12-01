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
// advisory (meta.advertencias), same shape either way — `from`/`to` are the absence's hours (HH:mm).
// Either can be null on its own (an open end, e.g. from "12:00" / to null = from noon to close), and
// both null means the whole day — four distinct phrasings, not one key with an interpolated
// "todo el día"/null, confirmed against the BE's actual shape by cmr-be-76 (01-dic-2026).
export function staffAbsentLabel(
  data: Record<string, unknown>,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const from = typeof data.from === "string" ? data.from : null;
  const to = typeof data.to === "string" ? data.to : null;
  if (from == null && to == null) return t("citas.staffAbsentAllDay");
  if (to == null) return t("citas.staffAbsentFrom", { from: from ?? "" });
  if (from == null) return t("citas.staffAbsentUntil", { to });
  return t("citas.staffAbsent", { from, to });
}
