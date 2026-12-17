import { test } from "node:test"
import assert from "node:assert/strict"

import {
  PATIENT_NOTE_MAX,
  mergeNotes,
  notesByVisit,
  noteActionKey,
  noteAuthor,
  noteContext,
  notePayload,
  patientNoteCheck,
  type PatientNote,
} from "./patient-notes.ts"

// Owner, 01-dic-2026: notes belong to the PATIENT (cmr-be #792, docs/specs/patient-notes.md), each with
// its author, optionally about one appointment or session. Handoff:
// docs/specs/patient-notes-handoff-fe.md.
function note(over: Partial<PatientNote> = {}): PatientNote {
  return {
    id: "n1",
    patientId: "p1",
    text: "Llamó",
    appointmentId: null,
    sessionId: null,
    clinicId: "c1",
    clinicName: "CMR Bayamon",
    authorStaffId: "s1",
    authorName: "Ana Ruiz",
    channel: "app",
    createdAt: "2026-12-01T14:00:00Z",
    ...over,
  }
}

test("a patient note must have text and fit the backend's 1000 characters (trimmed)", () => {
  assert.deepEqual(patientNoteCheck("  "), { empty: true, tooLong: false })
  assert.deepEqual(patientNoteCheck(` ${"x".repeat(PATIENT_NOTE_MAX)} `), {
    empty: false,
    tooLong: false,
  })
  assert.deepEqual(patientNoteCheck("x".repeat(PATIENT_NOTE_MAX + 1)), {
    empty: false,
    tooLong: true,
  })
})

test("the body: about this visit links the row's appointment or session; otherwise a general note", () => {
  assert.deepEqual(
    notePayload({ kind: "medical", id: "a1" }, true, "  hola "),
    {
      text: "hola",
      appointmentId: "a1",
    }
  )
  assert.deepEqual(notePayload({ kind: "service", id: "s1" }, true, "hola"), {
    text: "hola",
    sessionId: "s1",
  })
  assert.deepEqual(notePayload({ kind: "service", id: "s1" }, false, "hola"), {
    text: "hola",
  })
})

test("what a note is about: this visit, another visit (with its day), or the patient in general", () => {
  const row = { kind: "medical" as const, id: "a1" }
  const days = new Map([["a2", "2026-11-20"]])
  assert.deepEqual(noteContext(note({ appointmentId: "a1" }), row, days), {
    kind: "this",
  })
  assert.deepEqual(noteContext(note({ appointmentId: "a2" }), row, days), {
    kind: "visit",
    date: "2026-11-20",
  })
  // A linked visit outside the dialog's window: still a visit, day unknown.
  assert.deepEqual(noteContext(note({ sessionId: "zz" }), row, days), {
    kind: "visit",
    date: null,
  })
  assert.equal(noteContext(note(), row, days), null)
  // The row is a session: a note on that session is "this".
  assert.deepEqual(
    noteContext(note({ sessionId: "s9" }), { kind: "service", id: "s9" }, days),
    { kind: "this" }
  )
})

// Handoff motivo-de-cancelacion-en-el-panel: GET /patients/:id/notes mixes in the stage reasons.
const base: PatientNote = {
  id: "n", patientId: "p", text: "x", appointmentId: null, sessionId: null, clinicId: null,
  clinicName: null, authorStaffId: null, authorName: "Ana", channel: "app", createdAt: "2026-12-16T12:00:00Z",
}
const cancel: PatientNote = {
  ...base, id: "6cbe", text: "PACIENTE ESTA ENFERMO/JULIXA", authorName: "Dora Rivera",
  createdAt: "2026-12-16T18:22:50.851Z", appointmentId: "c5c3", kind: "stage_reason", action: "cancel",
}

test("a cancel stage_reason carries its label, author and date", () => {
  assert.equal(noteActionKey(cancel), "patientNotes.action.cancel")
  assert.deepEqual(noteAuthor(cancel), { name: "Dora Rivera" })
  assert.equal(cancel.createdAt, "2026-12-16T18:22:50.851Z")
})

test("a plain note has no label and reads as before", () => {
  assert.equal(noteActionKey(base), null)
  assert.equal(noteActionKey({ ...base, kind: "note", action: null }), null)
  assert.deepEqual(noteAuthor(base), { name: "Ana" })
})

test("no author: the channel says who (e.g. the voice assistant)", () => {
  assert.deepEqual(noteAuthor({ ...base, authorName: null, channel: "mcp" }), { key: "patientNotes.channel.mcp" })
})

test("newest first, added notes merged without duplicates", () => {
  const older = { ...base, id: "a", createdAt: "2026-12-10T10:00:00Z" }
  const newest = { ...base, id: "b", createdAt: "2026-12-17T10:00:00Z" }
  assert.deepEqual(mergeNotes([newest], [cancel, older, newest]).map((n) => n.id), ["b", "6cbe", "a"])
})

test("notesByVisit: newest note per visit and its count; general notes are left out", () => {
  const note = { ...base, id: "n1", appointmentId: "c5c3", createdAt: "2026-12-17T09:00:00Z" }
  const m = notesByVisit([cancel, note, { ...base, id: "g" }])
  assert.equal(m.get("c5c3")?.latest.id, "n1")
  assert.equal(m.get("c5c3")?.count, 2)
  assert.equal(m.size, 1)
})
