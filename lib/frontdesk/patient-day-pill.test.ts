import { test } from "node:test"
import assert from "node:assert/strict"

import { groupByPatient, pillPresentAt, type DaySession } from "./patient-day.ts"

const services = [
  { id: "s-apex", slug: "apex", name: "APEX", color: "#1d4ed8" },
  { id: "s-laser", slug: "laser", name: "LÁSER", color: "#ea580c" },
]
const ses = (id: string, patientId: string, serviceId: string, extra: Partial<DaySession> = {}): DaySession => ({
  id,
  patientId,
  serviceId,
  status: "pendiente",
  time: "09:00:00",
  ...extra,
})

// Handoff presente-verde-aunque-no-se-pueda-deshacer, 01-dic-2026 (Bayamón #103043): a session
// already in therapy ("en_terapia") still counts as PRESENT for the services pill — the owner's own
// correction, reverting e39a726a's narrower "only if this view can still undo it".
test("therapiesPresentAt: counts an arrived session regardless of stage (waiting, in therapy, done)", () => {
  for (const status of ["presente", "en_terapia", "asistido"]) {
    const [p] = groupByPatient([ses("a", "p1", "s-apex", { status, presentAt: "2026-11-30T08:27:00Z" })], [], services)
    assert.equal(p.therapiesPresentAt, "2026-11-30T08:27:00Z", `status ${status} should count as present`)
  }
})

test("therapiesPresentAt: «presente» with a calledAt (the called sub-stage) still counts", () => {
  const [p] = groupByPatient(
    [ses("a", "p1", "s-apex", { status: "presente", presentAt: "2026-11-30T08:27:00Z", calledAt: "2026-11-30T08:30:00Z" })],
    [],
    services
  )
  assert.equal(p.therapiesPresentAt, "2026-11-30T08:27:00Z")
})

test("therapiesPresentAt: a session still pendiente (never arrived) does not count", () => {
  const [p] = groupByPatient([ses("a", "p1", "s-apex", { status: "pendiente" })], [], services)
  assert.equal(p.therapiesPresentAt, null)
})

// #103390 (before e39a726a): an attended consultation must not light up the SERVICES view when no
// service session ever arrived — entities stay separate.
test("pillPresentAt: an attended consultation does not count as present in the services view", () => {
  const [p] = groupByPatient(
    [
      ses("a", "p1", "s-apex", { status: "pendiente" }),
      ses("b", "p1", "s-laser", { status: "pendiente" }),
    ],
    [{ id: "c1", pacienteId: "p1", paciente: "A", record: "1", estado: "atendida", presente: "2026-11-30T12:29:00Z" }],
    services
  )
  assert.equal(pillPresentAt("services", p), null)
  assert.equal(pillPresentAt("consultation", p), "2026-11-30T12:29:00Z")
  // The broad, list-sorting field still sees the consultation as "present" — untouched on purpose.
  assert.equal(p.presentAt, "2026-11-30T12:29:00Z")
})

test("pillPresentAt: each view reads its own entity; «all» is the earliest of whichever is present", () => {
  const both = { therapiesPresentAt: "2026-11-30T10:00:00Z", consultationPresentAt: "2026-11-30T09:00:00Z" }
  assert.equal(pillPresentAt("services", both), "2026-11-30T10:00:00Z")
  assert.equal(pillPresentAt("consultation", both), "2026-11-30T09:00:00Z")
  assert.equal(pillPresentAt("all", both), "2026-11-30T09:00:00Z")
  assert.equal(pillPresentAt("services", { therapiesPresentAt: null, consultationPresentAt: "2026-11-30T09:00:00Z" }), null)
  assert.equal(pillPresentAt("all", { therapiesPresentAt: null, consultationPresentAt: null }), null)
})
