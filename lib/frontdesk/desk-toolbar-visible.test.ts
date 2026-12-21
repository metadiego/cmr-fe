import { test } from "node:test"
import assert from "node:assert/strict"

import { deskToolbarVisible } from "./desk-toolbar-visible.ts"

const rows = [
  {
    clinicId: "bayamon",
    items: [
      { key: "noInvoiceChip", visible: false },
      { key: "liveLocation", visible: true },
    ],
  },
  { clinicId: "caguas", items: [{ key: "noInvoiceChip", visible: true }] },
]

test("visible while loading (fails OPEN), even for a key that will turn out hidden", () => {
  assert.equal(deskToolbarVisible("loading", undefined, "bayamon", "noInvoiceChip"), true)
})

test("visible on a read error (fails OPEN, not closed)", () => {
  assert.equal(deskToolbarVisible("fail", undefined, "bayamon", "noInvoiceChip"), true)
})

test("hidden only when the center's own row says visible === false", () => {
  assert.equal(deskToolbarVisible("ok", rows, "bayamon", "noInvoiceChip"), false)
})

test("visible for a center where the item is explicitly on", () => {
  assert.equal(deskToolbarVisible("ok", rows, "caguas", "noInvoiceChip"), true)
  assert.equal(deskToolbarVisible("ok", rows, "bayamon", "liveLocation"), true)
})

test("visible for a center with no row at all (fail open, not a silent hide)", () => {
  assert.equal(deskToolbarVisible("ok", rows, "unknown-center", "noInvoiceChip"), true)
})

test("visible for a key the response doesn't mention", () => {
  assert.equal(deskToolbarVisible("ok", rows, "bayamon", "bookMenu"), true)
})

test("visible with no active center yet", () => {
  assert.equal(deskToolbarVisible("ok", rows, undefined, "noInvoiceChip"), true)
})
