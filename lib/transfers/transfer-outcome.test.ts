import { test } from "node:test"
import assert from "node:assert/strict"

import { autoAcceptFailedReason, transferOutcome } from "./transfer-outcome.ts"

test("aplicada is applied; pendiente is pending", () => {
  assert.equal(transferOutcome(["aplicada"], []), "applied")
  assert.equal(transferOutcome(["pendiente"], undefined), "pending")
})

test("a batch with any pending transfer is pending", () => {
  assert.equal(transferOutcome(["aplicada", "pendiente"], null), "pending")
  assert.equal(transferOutcome(["aplicada", "aplicada"], []), "applied")
})

test("TRANSFER_AUTO_ACCEPT_FAILED wins: it arrives together with a pending status", () => {
  assert.equal(
    transferOutcome(["pendiente"], [{ code: "TRANSFER_AUTO_ACCEPT_FAILED" }]),
    "autoAcceptFailed",
  )
  assert.equal(transferOutcome(["pendiente"], [{ code: "OTHER" }]), "pending")
})

test("no status at all (older BE answer) reads as applied, as before", () => {
  assert.equal(transferOutcome([undefined], []), "applied")
})

test("autoAcceptFailedReason: the cause of the failed auto-accept, or null", () => {
  assert.equal(
    autoAcceptFailedReason([{ code: "TRANSFER_AUTO_ACCEPT_FAILED", reason: " El récord ya lo tiene otra persona " }]),
    "El récord ya lo tiene otra persona",
  )
  assert.equal(autoAcceptFailedReason([{ code: "TRANSFER_AUTO_ACCEPT_FAILED" }]), null)
  assert.equal(autoAcceptFailedReason([{ code: "OTHER", reason: "x" }]), null)
  assert.equal(autoAcceptFailedReason(undefined), null)
})
