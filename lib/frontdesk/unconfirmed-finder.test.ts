import { test } from "node:test"
import assert from "node:assert/strict"

import {
  canPresentNow,
  matchUnconfirmed,
  presentOutcome,
  type UnconfirmedRow,
} from "./unconfirmed-finder.ts"

// Shapes taken from the real v2 GET /appointments/day, Bayamón, 1-dec-2026.
const row = (o: Partial<UnconfirmedRow>): UnconfirmedRow => ({
  id: "a",
  kind: "medical",
  patient: {
    id: "p",
    name: "PADILLA ORTIZ, MARIA MILAGROS",
    recordNumber: "103401",
  },
  time: "09:00",
  typeLabel: "CONSULTA NUEVA",
  serviceName: null,
  isNewPatientType: true,
  bookingStatus: "booked",
  centerId: "c",
  allowedActions: ["confirm", "check_in", "cancel"],
  ...o,
})
const carlos = { id: "q", name: "CARLOS A DIAZ OSORIO", recordNumber: "91038" }

test("matchUnconfirmed: nothing on an empty box; name (accents/case ignored) or record; booked only", () => {
  const rows = [
    row({ id: "m" }),
    row({ id: "done", bookingStatus: "confirmed" }),
    row({
      id: "l",
      kind: "service",
      patient: carlos,
      time: "07:00",
      serviceName: "LÁSER",
      isNewPatientType: false,
    }),
  ]
  assert.deepEqual(matchUnconfirmed(rows, "  "), [])
  assert.deepEqual(
    matchUnconfirmed(rows, "pádilla").map((p) => p.rows.map((r) => r.id)),
    [["m"]]
  )
  assert.deepEqual(
    matchUnconfirmed(rows, "91038").map((p) => p.patientId),
    ["q"]
  )
  assert.deepEqual(matchUnconfirmed(rows, "zzzz"), [])
})

test("matchUnconfirmed groups a patient's services into ONE entry, earliest first, with the BE's actions", () => {
  const rows = [
    row({
      id: "pemf",
      kind: "service",
      patient: carlos,
      time: "08:00",
      serviceName: "PEMF",
      allowedActions: ["confirm", "check_in"],
    }),
    row({
      id: "laser",
      kind: "service",
      patient: carlos,
      time: "07:00",
      serviceName: "LÁSER",
      allowedActions: ["confirm"],
    }),
    row({ id: "m", time: "06:30" }),
  ]
  const [first, second] = matchUnconfirmed(rows, "o")
  assert.equal(first.patientId, "p")
  assert.equal(first.hasMedical, true)
  assert.deepEqual(
    second.rows.map((r) => r.id),
    ["laser", "pemf"]
  )
  assert.equal(second.time, "07:00")
  assert.equal(second.hasMedical, false)
  assert.equal(second.canConfirm, true)
  assert.equal(second.canCheckIn, false)
})

test("canPresentNow only for today", () => {
  assert.equal(canPresentNow("2026-12-01", "2026-12-01"), true)
  assert.equal(canPresentNow("2026-12-02", "2026-12-01"), false)
})

test("presentOutcome: arrived, needs data (with the fields), or failed — only these rows", () => {
  assert.deepEqual(presentOutcome({ failed: [] }, ["a"]), { kind: "arrived" })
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
      ["a", "b"]
    ),
    { kind: "needsData", fields }
  )
  assert.equal(
    presentOutcome({ failed: [{ id: "b", kind: "service", code: "X" }] }, [
      "a",
      "b",
    ]).kind,
    "failed"
  )
  assert.deepEqual(
    presentOutcome({ failed: [{ id: "other", kind: "medical", code: "X" }] }, [
      "a",
    ]),
    { kind: "arrived" }
  )
})
