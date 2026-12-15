import { test } from "node:test"
import assert from "node:assert/strict"

import { selfCheckInVisible } from "./self-check-in-visible.ts"

const rows = [
  { clinicId: "bayamon", selfCheckInEnabled: true },
  { clinicId: "caguas", selfCheckInEnabled: false },
]

test("hidden while loading, even for a center that will turn out enabled", () => {
  assert.equal(selfCheckInVisible("loading", undefined, "bayamon"), false)
})

test("hidden on a read error (fails closed, not open)", () => {
  assert.equal(selfCheckInVisible("fail", undefined, "bayamon"), false)
})

test("shown once loaded for a center with the switch on", () => {
  assert.equal(selfCheckInVisible("ok", rows, "bayamon"), true)
})

test("hidden for a center with the switch off — the Caguas bug", () => {
  assert.equal(selfCheckInVisible("ok", rows, "caguas"), false)
})

test("hidden for a center with no row at all", () => {
  assert.equal(selfCheckInVisible("ok", rows, "unknown-center"), false)
})

test("hidden with no active center yet", () => {
  assert.equal(selfCheckInVisible("ok", rows, undefined), false)
})
