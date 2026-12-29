import { test } from "node:test"
import assert from "node:assert/strict"

import { canCancelBooked, canMoveBooked, checkMove } from "./booked-move.ts"
import type { PatientAppointment } from "./patient-appointments.ts"

const row = (p: Partial<PatientAppointment>): PatientAppointment => ({
  id: "x",
  kind: "service",
  typeId: "s",
  date: "2026-12-03",
  time: "09:00",
  status: "booked",
  withLabel: null,
  isLive: true,
  rescheduled: false,
  showedUp: false,
  stageLabel: null,
  centerId: "bay",
  ...p,
})

test("a session moves with frontdesk.update in ITS center", () => {
  const held = { "frontdesk.update": ["bay"] }
  assert.equal(
    canMoveBooked(row({}), held, undefined, "2026-12-01", "10:00"),
    true
  )
  assert.equal(
    canMoveBooked(
      row({ centerId: "cag" }),
      held,
      undefined,
      "2026-12-01",
      "10:00"
    ),
    false
  )
  // No center on the row: the form's center decides.
  assert.equal(
    canMoveBooked(row({ centerId: null }), held, "bay", "2026-12-01", "10:00"),
    true
  )
  assert.equal(
    canMoveBooked(row({}), {}, undefined, "2026-12-01", "10:00"),
    false
  )
})

test("a consultation needs appointments.create AND .update there (the rail's rule)", () => {
  const med = row({ kind: "medical" })
  assert.equal(
    canMoveBooked(
      med,
      { "appointments.update": ["bay"] },
      undefined,
      "2026-12-01",
      "10:00"
    ),
    false
  )
  assert.equal(
    canMoveBooked(
      med,
      { "appointments.update": ["bay"], "appointments.create": ["bay"] },
      undefined,
      "2026-12-01",
      "10:00"
    ),
    true
  )
})

test("past days stay read-only; today's started row only once the patient showed up", () => {
  const held = { "frontdesk.update": ["bay"] }
  assert.equal(
    canMoveBooked(
      row({ date: "2026-11-30" }),
      held,
      undefined,
      "2026-12-01",
      "10:00"
    ),
    false
  )
  // Not shown up (still pending/confirmed): the hour already passed, but it was never missed
  // (cmr-be owner report, 11-dic-2026 — a today row with no arrival still moves).
  assert.equal(
    canMoveBooked(
      row({ date: "2026-12-01", time: "09:00" }),
      held,
      undefined,
      "2026-12-01",
      "10:00"
    ),
    true
  )
  assert.equal(
    canMoveBooked(
      row({ date: "2026-12-01", time: "09:00", showedUp: true, status: "en_terapia" }),
      held,
      undefined,
      "2026-12-01",
      "10:00"
    ),
    false
  )
  assert.equal(
    canMoveBooked(
      row({ date: "2026-12-01", time: "11:00" }),
      held,
      undefined,
      "2026-12-01",
      "10:00"
    ),
    true
  )
})

test("the move: a new day or hour, never the past, a Sunday or the same slot", () => {
  const a = { date: "2026-12-03", time: "09:00" }
  assert.deepEqual(checkMove(a, "2026-12-04", "9:00", "2026-12-01"), {
    ok: true,
    date: "2026-12-04",
    time: "09:00",
  })
  assert.deepEqual(checkMove(a, "2026-12-03", "10:00", "2026-12-01"), {
    ok: true,
    date: "2026-12-03",
    time: "10:00",
  })
  assert.deepEqual(checkMove(a, "2026-12-03", "09:00", "2026-12-01"), {
    ok: false,
    reason: "unchanged",
  })
  assert.deepEqual(checkMove(a, "2026-11-30", "09:00", "2026-12-01"), {
    ok: false,
    reason: "past",
  })
  assert.deepEqual(checkMove(a, "2026-12-06", "09:00", "2026-12-01"), {
    ok: false,
    reason: "sunday",
  })
  assert.deepEqual(checkMove(a, "", undefined, "2026-12-01"), {
    ok: false,
    reason: "noDate",
  })
})

test("a session is cancelled with frontdesk.create AND .update in ITS center", () => {
  const both = { "frontdesk.create": ["bay"], "frontdesk.update": ["bay"] }
  const can = (a: PatientAppointment, held: Parameters<typeof canCancelBooked>[1]) =>
    canCancelBooked(a, held, undefined, "2026-12-01", "10:00")
  assert.equal(can(row({}), both), true)
  assert.equal(can(row({}), { "frontdesk.update": ["bay"] }), false)
  assert.equal(can(row({ centerId: "cag" }), both), false)
  assert.equal(can(row({}), {}), false)
})

test("a consultation is cancelled with appointments.create AND .update", () => {
  const held = { "appointments.create": ["bay"], "appointments.update": ["bay"] }
  assert.equal(canCancelBooked(row({ kind: "medical" }), held, undefined, "2026-12-01", "10:00"), true)
  assert.equal(canCancelBooked(row({}), held, undefined, "2026-12-01", "10:00"), false)
})

test("never cancelled from here: a past day, or a patient who already arrived", () => {
  const held = { "frontdesk.create": ["bay"], "frontdesk.update": ["bay"] }
  assert.equal(canCancelBooked(row({ date: "2026-11-30" }), held, undefined, "2026-12-01", "10:00"), false)
  assert.equal(canCancelBooked(row({ showedUp: true }), held, undefined, "2026-12-03", "08:00"), false)
})
