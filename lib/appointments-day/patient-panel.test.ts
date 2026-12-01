import { test } from "node:test"
import assert from "node:assert/strict"

import {
  NOTE_MAX,
  noteCheck,
  noteLines,
  otherVisitNotes,
  splitVisits,
  visitStage,
  type PanelVisit,
} from "./patient-panel.ts"

// Owner, 01-dic-2026: the Citas row opens the patient with its notes (the notes of each appointment or
// session: the backend has no patient-level notes) and their upcoming / recent visits.
function visit(over: Partial<PanelVisit> = {}): PanelVisit {
  return {
    id: "v1",
    kind: "medical",
    date: "2026-12-01",
    time: "09:00",
    label: "Seguimiento",
    stage: "booked",
    notes: null,
    ...over,
  }
}
const ids = (vs: { id: string }[]) => vs.map((v) => v.id)

test("a notes field reads as one line per appended note; blank lines and spaces are dropped", () => {
  assert.deepEqual(noteLines("Llamó, confirma\n\n  Trae estudios  \n"), [
    "Llamó, confirma",
    "Trae estudios",
  ])
  assert.deepEqual(noteLines(null), [])
  assert.deepEqual(noteLines(""), [])
})

test("a note must have text and fit the backend's 500 characters (trimmed)", () => {
  assert.deepEqual(noteCheck("   "), { empty: true, tooLong: false })
  assert.deepEqual(noteCheck(" hola "), { empty: false, tooLong: false })
  assert.deepEqual(noteCheck(` ${"x".repeat(NOTE_MAX)} `), { empty: false, tooLong: false })
  assert.deepEqual(noteCheck("x".repeat(NOTE_MAX + 1)), { empty: false, tooLong: true })
})

test("upcoming = today onwards soonest first; recent = before today newest first; capped", () => {
  const vs = [
    visit({ id: "past-old", date: "2026-10-01" }),
    visit({ id: "today-late", date: "2026-12-01", time: "15:00" }),
    visit({ id: "future", date: "2026-12-10" }),
    visit({ id: "today-early", date: "2026-12-01", time: "08:00" }),
    visit({ id: "past-new", date: "2026-11-30", time: null }),
  ]
  const { upcoming, recent } = splitVisits(vs, "2026-12-01")
  assert.deepEqual(ids(upcoming), ["today-early", "today-late", "future"])
  assert.deepEqual(ids(recent), ["past-new", "past-old"])
  assert.deepEqual(ids(splitVisits(vs, "2026-12-01", 1).upcoming), ["today-early"])
})

test("other visits' notes: the current one left out, only those with notes, newest first", () => {
  const vs = [
    visit({ id: "current", notes: "esta" }),
    visit({ id: "old", date: "2026-09-01", notes: "vieja" }),
    visit({ id: "empty", date: "2026-11-01", notes: "  " }),
    visit({ id: "new", date: "2026-11-20", notes: "a\nb" }),
  ]
  const out = otherVisitNotes(vs, "current")
  assert.deepEqual(ids(out.map((x) => x.visit)), ["new", "old"])
  assert.deepEqual(out[0].lines, ["a", "b"])
})

test("a visit shows its care stage once arrived, else its booking stage", () => {
  assert.equal(visitStage({ bookingStatus: "arrived", careStatus: "done" }), "done")
  assert.equal(visitStage({ bookingStatus: "booked", careStatus: null }), "booked")
  assert.equal(visitStage({}), null)
})

test("the dialog's visits merge medical appointments and therapy sessions, both with their notes (review)", async () => {
  const { mergeVisits } = await import("./patient-panel.ts")
  const out = mergeVisits({
    appointments: [
      {
        id: "a1",
        date: "2026-11-20",
        time: "09:00",
        appointmentTypeId: "t1",
        bookingStatus: "arrived",
        careStatus: "done",
        notes: "llamó",
        clinicName: "CMR Bayamon",
      },
    ],
    sessions: [
      {
        id: "s1",
        date: "2026-11-28",
        time: "10:30",
        serviceId: "svc",
        bookingStatus: "booked",
        careStatus: null,
        notes: "[SMS 11/28] llego tarde",
        clinicName: null,
      },
    ],
    typeNames: new Map([["t1", "Consulta seguimiento"]]),
    sessionLabels: new Map([["s1", "LÁSER"]]),
  })
  assert.deepEqual(
    out.map((v) => [v.id, v.kind, v.label, v.stage, v.notes, v.time]),
    [
      ["a1", "medical", "Consulta seguimiento", "done", "llamó", "09:00"],
      ["s1", "service", "LÁSER", "booked", "[SMS 11/28] llego tarde", "10:30"],
    ]
  )
})

test("the dialog's visit window: one year back, six months ahead of the center's day", async () => {
  const { visitWindow } = await import("./patient-panel.ts")
  assert.deepEqual(visitWindow("2026-12-01"), { from: "2025-12-01", to: "2027-06-01" })
  assert.deepEqual(visitWindow("2024-02-29"), { from: "2023-03-01", to: "2024-08-29" })
})
