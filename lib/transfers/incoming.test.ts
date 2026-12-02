import { test } from "node:test"
import assert from "node:assert/strict"

import {
  canAnswer,
  itemAmount,
  permissionFor,
  closeReasonMissing,
  hopStatus,
  oldestFirst,
  recordOf,
} from "./incoming.ts"

test("the record is read under either name", () => {
  assert.equal(
    recordOf({
      patient: { id: "p", name: null, medicalRecordNumber: "103058" },
    }),
    "103058"
  )
  assert.equal(
    recordOf({ patient: { id: "p", name: null, record: "103058" } }),
    "103058"
  )
  assert.equal(recordOf({ patient: null }), null)
})

test("the inbox goes oldest first, unreadable dates last, ties stable", () => {
  const rows = [
    { id: "b", requestedAt: "2026-12-02T20:00:00Z" },
    { id: "x", requestedAt: "not a date" },
    { id: "a", requestedAt: "2026-12-01T09:00:00Z" },
    { id: "c", requestedAt: "2026-12-02T20:00:00Z" },
  ]
  assert.deepEqual(
    oldestFirst(rows).map((r) => r.id),
    ["a", "b", "c", "x"]
  )
})

test("only the destination center's acceptors may answer", () => {
  const row = {
    kind: "patient_move",
    destination: { clinicId: "caguas", center: "CMR Caguas" },
  }
  assert.equal(canAnswer(row, { "invoice.transfer.accept": ["caguas"] }), true)
  assert.equal(
    canAnswer(row, { "invoice.transfer.accept": ["bayamon"] }),
    false
  )
  assert.equal(canAnswer(row, { "invoice.transfer.accept": null }), false)
})

test("stock is answered with inventory.receive, and only that (cmr-be #815)", () => {
  const stock = {
    kind: "inventory",
    destination: { clinicId: "caguas", center: "CMR Caguas" },
  }
  assert.equal(permissionFor("inventory"), "inventory.receive")
  assert.equal(permissionFor("treatment"), "invoice.transfer.accept")
  assert.equal(
    canAnswer(stock, { "invoice.transfer.accept": ["caguas"] }),
    false
  )
  assert.equal(canAnswer(stock, { "inventory.receive": ["caguas"] }), true)
})

test("a line reads sessions, or a quantity for stock", () => {
  assert.deepEqual(itemAmount({ sessions: 3 }), { unit: "sessions", n: 3 })
  assert.deepEqual(itemAmount({ quantity: 13 }), { unit: "quantity", n: 13 })
  assert.deepEqual(itemAmount({}), { unit: "sessions", n: 0 })
})

test("a hop without status was applied; a blank reason is missing", () => {
  assert.equal(hopStatus({}), "aplicada")
  assert.equal(hopStatus({ status: "pendiente" }), "pendiente")
  assert.equal(closeReasonMissing("   "), true)
  assert.equal(closeReasonMissing("Se queda en Bayamón"), false)
})
