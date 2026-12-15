import { ApiError } from "./types.ts";

// Hard blocks on booking/rescheduling an appointment (cmr-be #696/#697, handoff
// .personal/handoff-citas-en-curso-y-fecha-pasada.md): the visit is already live, or the date is past.
// Shown inline in the booking/reschedule form — never a generic toast.
const BLOCKING_CODES = new Set(["VISIT_IN_PROGRESS", "APPOINTMENT_DATE_IN_PAST"]);

export function citaBlockingCode(err: unknown): string | null {
  return err instanceof ApiError && BLOCKING_CODES.has(err.code) ? err.code : null;
}

// The "staff absence" agenda rule (cmr-be #795, handoff
// .personal/handoff-regla-ausencia-del-medico.md): blocking or an advisory (meta.advertencias), same
// shape either way. Dispatched by `labelKey`, not `code` — live-verified 01-dic-2026 booking Dr.
// Caraballo (an absence registered from 12:00, open-ended) past noon: the actual 400 body is
// `{code: "VALIDATION_ERROR", message, labelKey: "citas.staffAbsent"}`, with NO `from`/`to`/`fecha`/
// `reason` fields at all — not the APPOINTMENT_STAFF_ABSENT code nor the structured data the handoff
// described. `"from" in data` (not just `data.from == null`) tells "BE sent null" (a real whole-day
// absence) apart from "BE sent nothing" (today's reality) — the first is staffAbsentAllDay, the
// second falls back to the generic, parameter-free staffAbsentRule rather than guessing hours.
export function staffAbsentLabel(
  data: Record<string, unknown>,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (!("from" in data) && !("to" in data)) return t("citas.staffAbsentRule");
  const from = typeof data.from === "string" ? data.from : null;
  const to = typeof data.to === "string" ? data.to : null;
  if (from == null && to == null) return t("citas.staffAbsentAllDay");
  if (to == null) return t("citas.staffAbsentFrom", { from: from ?? "" });
  if (from == null) return t("citas.staffAbsentUntil", { to });
  return t("citas.staffAbsent", { from, to });
}

// The call-center cap of a resource time window (cmr-be #874, docs/specs/time-window-call-center-cap-handoff-fe.md):
// a 409 THERAPY_WINDOW_BOOKER_CAP_REACHED with labelKey therapies.windowBookerCapReached and the window,
// cap and booked count in the body. Without the window's times, the short parameter-free text.
export function windowBookerCapLabel(
  data: Record<string, unknown>,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const w = (data.window ?? null) as { name?: unknown; startsAt?: unknown; endsAt?: unknown } | null;
  const from = typeof w?.startsAt === "string" ? w.startsAt : null;
  const to = typeof w?.endsAt === "string" ? w.endsAt : null;
  const booked = typeof data.booked === "number" ? data.booked : typeof data.cap === "number" ? data.cap : null;
  if (!from || !to || booked == null) return t("therapies.windowBookerCapReached");
  const name = typeof w?.name === "string" && w.name.trim() ? w.name : null;
  return name
    ? t("therapies.windowBookerCapReachedNamed", { name, from, to, booked })
    : t("therapies.windowBookerCapReachedHours", { from, to, booked });
}
