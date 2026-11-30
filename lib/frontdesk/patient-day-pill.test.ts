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

// Handoff pastilla-presente-solo-si-se-puede-deshacer, 30-nov-2026 (Bayamón #103390): an attended
// consultation with both therapies still booked used to make the services view show a green
// "Presente" pill with nothing behind it to undo.
test("therapiesUndoAt/consultUndoAt: only an arrival THIS kind can still undo counts, not any arrival", () => {
  const [p] = groupByPatient(
    [
      ses("a", "p1", "s-apex", { status: "pendiente" }),
      ses("b", "p1", "s-laser", { status: "pendiente" }),
    ],
    [{ id: "c1", pacienteId: "p1", paciente: "A", record: "1", estado: "atendida", presente: "2026-11-30T12:29:00Z" }],
    services
  )
  // Nothing booked ever arrived, and the consultation is already done: nothing to undo anywhere.
  assert.equal(p.therapiesUndoAt, null)
  assert.equal(p.consultUndoAt, null)
  // The broad, list-sorting field still sees the consultation as "present" — untouched on purpose.
  assert.equal(p.presentAt, "2026-11-30T12:29:00Z")
})

test("therapiesUndoAt: a session still waiting (or called) counts; one already in therapy or done does not", () => {
  const waiting = groupByPatient(
    [ses("a", "p1", "s-apex", { status: "presente", presentAt: "2026-11-30T09:00:00Z" })],
    [],
    services
  )[0]
  assert.equal(waiting.therapiesUndoAt, "2026-11-30T09:00:00Z")

  const inTherapy = groupByPatient(
    [ses("a", "p1", "s-apex", { status: "en_terapia", presentAt: "2026-11-30T09:00:00Z" })],
    [],
    services
  )[0]
  assert.equal(inTherapy.therapiesUndoAt, null)
})

test("consultUndoAt: waiting and triage both count (undoPresentConsultAction); in consultation and done do not", () => {
  const at = "2026-11-30T12:29:00Z"
  const consultOf = (estado: string) =>
    groupByPatient([], [{ id: "c1", pacienteId: "p1", paciente: "A", record: "1", estado, presente: at }], services)[0]
  assert.equal(consultOf("presente").consultUndoAt, at)
  assert.equal(consultOf("triage").consultUndoAt, at)
  assert.equal(consultOf("en_consulta").consultUndoAt, null)
  assert.equal(consultOf("atendida").consultUndoAt, null)
})

test("pillPresentAt: each view reads only its own undoable stamp; «all» is the earliest of whichever is undoable", () => {
  const both = { therapiesUndoAt: "2026-11-30T10:00:00Z", consultUndoAt: "2026-11-30T09:00:00Z" }
  assert.equal(pillPresentAt("services", both), "2026-11-30T10:00:00Z")
  assert.equal(pillPresentAt("consultation", both), "2026-11-30T09:00:00Z")
  assert.equal(pillPresentAt("all", both), "2026-11-30T09:00:00Z")
  assert.equal(pillPresentAt("services", { therapiesUndoAt: null, consultUndoAt: "2026-11-30T09:00:00Z" }), null)
  assert.equal(pillPresentAt("all", { therapiesUndoAt: null, consultUndoAt: null }), null)
})
