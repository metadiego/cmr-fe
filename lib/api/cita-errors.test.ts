import { test } from "node:test"
import assert from "node:assert/strict"
import { citaBlockingCode, staffAbsentLabel, windowBookerCapLabel } from "./cita-errors.ts"
import { ApiError } from "./types.ts"

test("VISIT_IN_PROGRESS: returns its own code", () => {
  const err = new ApiError("VISIT_IN_PROGRESS", "visita en curso", 409, undefined, "citas.error.visit_in_progress", { estado: "presente" })
  assert.equal(citaBlockingCode(err), "VISIT_IN_PROGRESS")
})

test("APPOINTMENT_DATE_IN_PAST: returns its own code", () => {
  const err = new ApiError("APPOINTMENT_DATE_IN_PAST", "fecha pasada", 400, undefined, "citas.error.date_in_past", { fecha: "2026-01-01" })
  assert.equal(citaBlockingCode(err), "APPOINTMENT_DATE_IN_PAST")
})

test("a different ApiError code: null — this is not a blocking error", () => {
  const err = new ApiError("OTRO_CODIGO", "algo más", 400)
  assert.equal(citaBlockingCode(err), null)
})

test("a non-ApiError value (network failure, plain Error): null, never throws", () => {
  assert.equal(citaBlockingCode(new Error("network down")), null)
  assert.equal(citaBlockingCode("boom"), null)
  assert.equal(citaBlockingCode(null), null)
  assert.equal(citaBlockingCode(undefined), null)
})

// A translator that answers its key and values, so the test reads exactly what reached ICU —
// never the real intl-messageformat engine, which these fixtures don't exercise.
const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}(${JSON.stringify(values)})` : key

test("staffAbsentLabel: a partial-day absence uses the bounded key with the real hours", () => {
  assert.equal(
    staffAbsentLabel({ from: "12:00", to: "17:00" }, t),
    'citas.staffAbsent({"from":"12:00","to":"17:00"})',
  )
})

test("staffAbsentLabel: both hours null (whole day) uses the all-day key, with no params — never interpolates a literal null", () => {
  assert.equal(staffAbsentLabel({ from: null, to: null }, t), "citas.staffAbsentAllDay")
})

// Live-verified 01-dic-2026 (booking Dr. Caraballo past his noon absence): the BE's actual body is
// {code: "VALIDATION_ERROR", message, labelKey: "citas.staffAbsent"} — no from/to/fecha/reason at
// all, NOT null ones. That is a different case from "BE explicitly sent null" (a real whole-day
// absence): without the keys at all, the generic citas.staffAbsentRule is the honest fallback —
// never a guess at "todo el día" when the real hours are simply missing from the payload.
test("staffAbsentLabel: from/to keys absent entirely (today's actual BE body) — the generic rule key, not staffAbsentAllDay", () => {
  assert.equal(
    staffAbsentLabel({ code: "VALIDATION_ERROR", message: "...", labelKey: "citas.staffAbsent" }, t),
    "citas.staffAbsentRule",
  )
  assert.equal(staffAbsentLabel({}, t), "citas.staffAbsentRule")
})

// cmr-be-76 (01-dic-2026): from can carry an hour while to is null — "from noon to close" — and
// vice versa. Each open end is its own key, never "{from}–null".
test("staffAbsentLabel: open end (from set, to null) — 'desde las {from}', never '{from}–null'", () => {
  assert.equal(staffAbsentLabel({ from: "12:00", to: null }, t), 'citas.staffAbsentFrom({"from":"12:00"})')
})

test("staffAbsentLabel: open start (from null, to set) — 'hasta las {to}', never 'null–{to}'", () => {
  assert.equal(staffAbsentLabel({ from: null, to: "09:00" }, t), 'citas.staffAbsentUntil({"to":"09:00"})')
})

// The 409 body copied from docs/specs/time-window-call-center-cap-handoff-fe.md (cmr-be #874).
test("windowBookerCapLabel: named window, hours and count from the 409 body", () => {
  const data = { window: { id: "w", name: "Almuerzo de técnicos", startsAt: "11:00", endsAt: "12:00" }, cap: 2, booked: 2 }
  assert.equal(
    windowBookerCapLabel(data, t),
    t("therapies.windowBookerCapReachedNamed", { name: "Almuerzo de técnicos", from: "11:00", to: "12:00", booked: 2 }),
  )
})

test("windowBookerCapLabel: no name says the hours; no window falls back to the short text", () => {
  assert.equal(
    windowBookerCapLabel({ window: { name: null, startsAt: "11:00", endsAt: "12:00" }, booked: 3 }, t),
    t("therapies.windowBookerCapReachedHours", { from: "11:00", to: "12:00", booked: 3 }),
  )
  assert.equal(windowBookerCapLabel({ cap: 2 }, t), "therapies.windowBookerCapReached")
})
