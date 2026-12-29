import { test } from "node:test"
import assert from "node:assert/strict"

import { autoAcceptFailedReason, ownerNotCopied, transferOutcome } from "./transfer-outcome.ts"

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

test("ownerNotCopied: the move is applied and the notice is told apart from the auto-accept one", () => {
  const warnings = [{ code: "PATIENT_MOVE_OWNER_NOT_SET" }]
  assert.equal(ownerNotCopied(warnings), true)
  assert.equal(transferOutcome(["aplicada"], warnings), "applied")
  assert.equal(ownerNotCopied([{ code: "TRANSFER_AUTO_ACCEPT_FAILED" }]), false)
  assert.equal(ownerNotCopied([]), false)
  assert.equal(ownerNotCopied(undefined), false)
})
