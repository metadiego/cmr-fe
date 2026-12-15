import { test } from "node:test"
import assert from "node:assert/strict"

import {
  closePackageForm,
  legacyPackageCorrectionInvalid,
  legacyPackageCorrectionMissing,
  legacyPackageCorrectionPayload,
  pendingPreview,
  type LegacyPackageCorrectionForm,
} from "./legacy-package-correction.ts"

const form = (
  over: Partial<LegacyPackageCorrectionForm> = {}
): LegacyPackageCorrectionForm => ({
  totalSessions: "12",
  deliveredSessions: "6",
  transferredSessions: "0",
  motivo: "El legado marca 6/12",
  ...over,
})

test("missing: all three empty", () => {
  assert.deepEqual(
    legacyPackageCorrectionMissing(
      form({
        totalSessions: "",
        deliveredSessions: "",
        transferredSessions: "",
        motivo: "",
      })
    ),
    ["total", "delivered", "transferred", "reason"]
  )
})

test("missing: nothing missing once filled", () => {
  assert.deepEqual(legacyPackageCorrectionMissing(form()), [])
})

test("invalid: null while a number is still empty (missing owns that, not invalid)", () => {
  assert.equal(
    legacyPackageCorrectionInvalid(form({ totalSessions: "" })),
    null
  )
})

test("invalid: not an integer", () => {
  assert.equal(
    legacyPackageCorrectionInvalid(form({ totalSessions: "12.5" })),
    "notInteger"
  )
})

test("invalid: negative", () => {
  assert.equal(
    legacyPackageCorrectionInvalid(form({ deliveredSessions: "-1" })),
    "negative"
  )
})

test("invalid: delivered over total", () => {
  assert.equal(
    legacyPackageCorrectionInvalid(
      form({ totalSessions: "4", deliveredSessions: "6" })
    ),
    "deliveredOverTotal"
  )
})

test("invalid: null once both numbers are sane", () => {
  assert.equal(legacyPackageCorrectionInvalid(form()), null)
})

test("closePackageForm: total becomes delivered", () => {
  assert.equal(
    closePackageForm(form({ totalSessions: "12", deliveredSessions: "6" }))
      .totalSessions,
    "6"
  )
})

test("payload: sends only what changed from the package's current numbers", () => {
  const p = legacyPackageCorrectionPayload(
    form({ totalSessions: "12", deliveredSessions: "4" }),
    {
      totalSessions: 12,
      deliveredSessions: 6,
      transferredSessions: 0,
    }
  )
  assert.deepEqual(p, { motivo: "El legado marca 6/12", deliveredSessions: 4 })
})

test("payload: both fields when both changed", () => {
  const p = legacyPackageCorrectionPayload(
    form({ totalSessions: "10", deliveredSessions: "4" }),
    {
      totalSessions: 12,
      deliveredSessions: 6,
      transferredSessions: 0,
    }
  )
  assert.deepEqual(p, {
    motivo: "El legado marca 6/12",
    totalSessions: 10,
    deliveredSessions: 4,
  })
})

test("payload: neither field when nothing changed", () => {
  const p = legacyPackageCorrectionPayload(
    form({ totalSessions: "12", deliveredSessions: "6" }),
    {
      totalSessions: 12,
      deliveredSessions: 6,
      transferredSessions: 0,
    }
  )
  assert.deepEqual(p, { motivo: "El legado marca 6/12" })
})

test("transferred: invalid when negative or not whole; sent only when it moved", () => {
  assert.equal(
    legacyPackageCorrectionInvalid(form({ transferredSessions: "-1" })),
    "negative"
  )
  assert.equal(
    legacyPackageCorrectionInvalid(form({ transferredSessions: "1.5" })),
    "notInteger"
  )
  // Martina Vidro Vega, Bayamón 102675: 4 total / 2 delivered / 3 transferred → transferred 0 leaves 2 pending.
  const p = legacyPackageCorrectionPayload(
    form({
      totalSessions: "4",
      deliveredSessions: "2",
      transferredSessions: "0",
    }),
    {
      totalSessions: 4,
      deliveredSessions: 2,
      transferredSessions: 3,
    }
  )
  assert.deepEqual(p, {
    motivo: "El legado marca 6/12",
    transferredSessions: 0,
  })
})

test("pending preview: total − delivered − transferred − refunded, never below zero", () => {
  assert.equal(
    pendingPreview(
      form({
        totalSessions: "4",
        deliveredSessions: "2",
        transferredSessions: "0",
      }),
      0
    ),
    2
  )
  assert.equal(
    pendingPreview(
      form({
        totalSessions: "4",
        deliveredSessions: "2",
        transferredSessions: "3",
      }),
      0
    ),
    0
  )
  assert.equal(
    pendingPreview(
      form({
        totalSessions: "12",
        deliveredSessions: "6",
        transferredSessions: "1",
      }),
      2
    ),
    3
  )
  assert.equal(pendingPreview(form({ transferredSessions: "" }), 0), null)
})

test("closePackageForm: transferred and refunded count too, so nothing stays pending", () => {
  const f = closePackageForm(
    form({ deliveredSessions: "2", transferredSessions: "3" }),
    1
  )
  assert.equal(f.totalSessions, "6")
  assert.equal(pendingPreview(f, 1), 0)
})
