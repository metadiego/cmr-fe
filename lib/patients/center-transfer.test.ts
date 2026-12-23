import { test } from "node:test"
import assert from "node:assert/strict"

import {
  confirmedRecord,
  centerMoveItems,
  selfMoveIsTotal,
  destinationCenters,
  sessionsMoving,
  transferBlock,
} from "./center-transfer.ts"
import type { CenterTransferSimulation } from "../api/patient-center-transfer.ts"

const sim = (
  over: Partial<CenterTransferSimulation> = {}
): CenterTransferSimulation => ({
  patient: {
    id: "p",
    name: "RAMIREZ RODRIGUEZ SANTOS",
    medicalRecordNumber: "103058",
    clinicId: "bay",
  },
  destination: { clinicId: "cag", name: "CMR Caguas" },
  chart: { action: "create", id: null, medicalRecordNumber: "103058" },
  packages: [{ id: "k", product: "Plaquex", pending: 3 }],
  sessions: 3,
  futureBookings: 0,
  conflict: null,
  ...over,
})

test("destinations: every other active center, once, by name", () => {
  const out = destinationCenters(
    [
      { id: "bay", name: "CMR Bayamón" },
      { id: "pon", name: "CMR Ponce", active: false },
      { id: "cag", name: "CMR Caguas", active: true },
      { id: "are", name: "CMR Arecibo" },
      { id: "cag", name: "CMR Caguas" },
    ],
    "bay"
  )
  assert.deepEqual(
    out.map((c) => c.id),
    ["are", "cag"]
  )
})

test("no conflict never blocks; each conflict blocks with its own sentence", () => {
  assert.equal(transferBlock(null), null)
  assert.equal(transferBlock(sim()), null)
  assert.deepEqual(
    transferBlock(
      sim({
        conflict: {
          code: "PATIENT_RECORD_HELD_IN_CENTER",
          charts: [
            { id: "x", name: "PEREZ ANA", medicalRecordNumber: "103058" },
          ],
        },
      })
    ),
    { key: "heldByOther", center: "CMR Caguas", names: "PEREZ ANA #103058" }
  )
  assert.deepEqual(
    transferBlock(
      sim({
        conflict: {
          code: "PATIENT_DUPLICATE_CHARTS_IN_CENTER",
          charts: [{ id: "a" }, { id: "b" }],
        },
      })
    ),
    { key: "duplicateCharts", center: "CMR Caguas", n: 2 }
  )
  assert.deepEqual(
    transferBlock(sim({ conflict: { code: "PATIENT_RECORD_HELD_IN_CENTER" } })),
    {
      key: "heldByOther",
      center: "CMR Caguas",
      names: "—",
    }
  )
})

test("a chart that may be this person does not block: it is asked about on Confirmar", () => {
  const code = "PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER" as const
  assert.equal(transferBlock(sim({ conflict: { code, charts: [{ id: "a" }] } })), null)
  assert.equal(transferBlock(sim({ conflict: { code, count: 1, charts: [] } })), null)
})

test("sessions moving: the BE total, else the packages' sum", () => {
  assert.equal(sessionsMoving(sim()), 3)
  assert.equal(
    sessionsMoving(
      sim({
        sessions: undefined as unknown as number,
        packages: [
          { id: "a", product: null, pending: 2 },
          { id: "b", product: null, pending: 1 },
        ],
      })
    ),
    3
  )
})

test("the follow-up conflict shape: count wins, hidden charts read as —", () => {
  assert.deepEqual(
    transferBlock(
      sim({
        conflict: {
          code: "PATIENT_DUPLICATE_CHARTS_IN_CENTER",
          count: 3,
          charts: [],
        },
      })
    ),
    { key: "duplicateCharts", center: "CMR Caguas", n: 3 }
  )
  assert.deepEqual(
    transferBlock(
      sim({
        conflict: {
          code: "PATIENT_RECORD_HELD_IN_CENTER",
          count: 1,
          charts: [],
        },
      })
    ),
    {
      key: "heldByOther",
      center: "CMR Caguas",
      names: "—",
    }
  )
})

test("the confirmed record comes under either name", () => {
  assert.equal(confirmedRecord({ medicalRecordNumber: "103058" }), "103058")
  assert.equal(confirmedRecord({ record: "103058" }), "103058")
  assert.equal(confirmedRecord({}), null)
})

test("a same-patient move is total only with every package ticked at all its sessions", () => {
  const pend = [
    { id: "a", pending: 3 },
    { id: "b", pending: 2 },
  ]
  assert.equal(selfMoveIsTotal([], {}, {}), true)
  assert.equal(
    selfMoveIsTotal(pend, { a: true, b: true }, { a: "3", b: "2" }),
    true
  )
  assert.equal(selfMoveIsTotal(pend, { a: true, b: true }, { a: "3" }), true)
  assert.equal(
    selfMoveIsTotal(pend, { a: true, b: false }, { a: "3", b: "2" }),
    false
  )
  assert.equal(
    selfMoveIsTotal(pend, { a: true, b: true }, { a: "2", b: "2" }),
    false
  )
})

test("the center move sends no items when total, and the ticked packages when partial", () => {
  const pend = [
    { id: "a", pending: 3 },
    { id: "b", pending: 2 },
  ]
  assert.equal(centerMoveItems(pend, { a: true, b: true }, {}), undefined)
  assert.equal(centerMoveItems([], {}, {}), undefined)
  // Santos back to Bayamón: 1 of the 3 Plaquex sessions.
  assert.deepEqual(
    centerMoveItems(pend, { a: true, b: false }, { a: "1", b: "2" }),
    [{ packageId: "a", sessions: 1 }]
  )
  // Nothing ticked: an empty list the tab must not send (the BE answers 400).
  assert.deepEqual(centerMoveItems(pend, {}, {}), [])
})
