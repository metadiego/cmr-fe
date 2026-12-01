import { test } from "node:test"
import assert from "node:assert/strict"

import {
  CONSULTATION_STAGES,
  consultationEntryMinutes,
  consultationEntryName,
  consultationEntryRecord,
  consultationTotal,
  inConsultationByDoctor,
} from "./consultation-queue.ts"
import type { QueueConsultationEntry } from "../api/frontdesk-queue.ts"

// Shapes taken from the real v2 GET /frontdesk/queue, Bayamón, 1-dec-2026.
const base: QueueConsultationEntry = {
  appointmentId: "a",
  clinicId: "c",
  patientId: "p",
  patientName: "PEDRO SAN MIGUEL MIRANDA",
  medicalRecordNumber: "15334",
  patient: null,
  doctorId: null,
  doctorName: null,
  arrivedAt: "2026-12-01T13:56:01.589Z",
  waitMinutes: 74,
  since: null,
  minutes: null,
}

test("consultationTotal adds the three stages and is 0 without the block", () => {
  assert.equal(
    consultationTotal({
      totals: { waiting: 2, triage: 0, inConsultation: 1 },
      waiting: [],
      triage: [],
      inConsultation: [],
    }),
    3
  )
  assert.equal(consultationTotal(undefined), 0)
  assert.equal(consultationTotal(null), 0)
})

test("name and record prefer the nested ref and fall back to the flat fields when it is null", () => {
  assert.equal(consultationEntryName(base), "PEDRO SAN MIGUEL MIRANDA")
  assert.equal(consultationEntryRecord(base), "15334")
  const nested = {
    ...base,
    patient: {
      id: "p",
      medicalRecordNumber: "103396",
      name: "LUGO CRUZ, GILBERT",
    },
  }
  assert.equal(consultationEntryName(nested), "LUGO CRUZ, GILBERT")
  assert.equal(consultationEntryRecord(nested), "103396")
  assert.equal(consultationEntryName({ ...base, patientName: null }), "—")
})

test("minutes: waiting time in the room, stage time afterwards", () => {
  const inside = {
    ...base,
    waitMinutes: 5,
    since: "2026-12-01T15:05:02.636Z",
    minutes: 3,
  }
  assert.equal(consultationEntryMinutes(base, "waiting"), 74)
  assert.equal(consultationEntryMinutes(inside, "inConsultation"), 3)
  assert.equal(consultationEntryMinutes(inside, CONSULTATION_STAGES[1]), 3)
})

test("CONSULTATION_STAGES lists the three buckets in screen order", () => {
  const block = {
    totals: { waiting: 0, triage: 0, inConsultation: 0 },
    waiting: [],
    triage: [],
    inConsultation: [],
  }
  assert.deepEqual(
    CONSULTATION_STAGES,
    Object.keys(block).filter((k) => k !== "totals")
  )
  assert.equal(CONSULTATION_STAGES[0], "waiting")
  assert.equal(CONSULTATION_STAGES[2], "inConsultation")
})

test("inConsultationByDoctor groups by doctor (none last), longest first, and keeps two patients of one doctor", () => {
  const e = (
    doctorName: string | null,
    minutes: number,
    patientName: string
  ) => ({ ...base, doctorName, minutes, patientName })
  const out = inConsultationByDoctor([
    e(null, 9, "X"),
    e("Idamys Herrera", 3, "A"),
    e("Emmanuel Martinez", 5, "B"),
    e("Idamys Herrera", 12, "C"),
  ])
  assert.deepEqual(
    out.map((r) => r.patientName),
    ["B", "C", "A", "X"]
  )
})
