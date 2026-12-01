import { test } from "node:test"
import assert from "node:assert/strict"

import {
  canPresentNow,
  matchUnconfirmed,
  presentOutcome,
  type UnconfirmedAppointment,
} from "./unconfirmed-finder.ts"

const row = (o: Partial<UnconfirmedAppointment>): UnconfirmedAppointment => ({
  id: "a",
  clinicId: "c",
  patientId: "p",
  date: "2026-12-01",
  time: "09:00",
  doctorName: "Edwin Perez",
  isFirstVisit: true,
  patient: {
    id: "p",
    name: "PADILLA ORTIZ, MARIA MILAGROS",
    medicalRecordNumber: "103401",
  },
  ...o,
})

test("matchUnconfirmed: nothing on an empty box; name (accents/case ignored) or record; earliest first", () => {
  const rows = [
    row({ id: "late", time: "11:00" }),
    row({ id: "early", time: "07:00" }),
    row({
      id: "other",
      patient: { id: "q", name: "CYNTHIA MARCANO", medicalRecordNumber: null },
    }),
  ]
  assert.deepEqual(matchUnconfirmed(rows, "  "), [])
  assert.deepEqual(
    matchUnconfirmed(rows, "pádilla").map((r) => r.id),
    ["early", "late"]
  )
  assert.deepEqual(
    matchUnconfirmed(rows, "103401").map((r) => r.id),
    ["early", "late"]
  )
  assert.deepEqual(
    matchUnconfirmed(rows, "marcano").map((r) => r.id),
    ["other"]
  )
  assert.deepEqual(matchUnconfirmed([row({ patient: null })], "padilla"), [])
})

test("canPresentNow only for today", () => {
  assert.equal(canPresentNow(row({}), "2026-12-01"), true)
  assert.equal(canPresentNow(row({ date: "2026-12-02" }), "2026-12-01"), false)
})

test("presentOutcome: arrived, needs data (with the fields), or failed — only this appointment's rows", () => {
  assert.deepEqual(presentOutcome({ failed: [] }, "a"), { kind: "arrived" })
  const fields = [{ key: "docId" }] as never
  assert.deepEqual(
    presentOutcome(
      {
        failed: [
          {
            id: "a",
            kind: "medical",
            code: "PACIENTE_DATOS_REQUERIDOS",
            missingFields: fields,
          },
        ],
      },
      "a"
    ),
    { kind: "needsData", fields }
  )
  assert.equal(
    presentOutcome({ failed: [{ id: "a", kind: "medical", code: "X" }] }, "a")
      .kind,
    "failed"
  )
  assert.deepEqual(
    presentOutcome(
      { failed: [{ id: "other", kind: "medical", code: "X" }] },
      "a"
    ),
    { kind: "arrived" }
  )
})
