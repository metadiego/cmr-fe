import assert from "node:assert/strict"
import { test } from "node:test"

import { boardKey, boardQuery } from "./board-request.ts"

const base = { service: "laser", date: "2026-12-28" }

test("without patients: the whole board, exactly as before", () => {
  assert.equal(boardQuery(base), "service=laser&date=2026-12-28")
  assert.equal(boardQuery({ ...base, patientIds: [] }), "service=laser&date=2026-12-28")
})

test("the patients travel comma-separated", () => {
  assert.equal(new URLSearchParams(boardQuery({ ...base, patientIds: ["a", "b"] })).get("patientIds"), "a,b")
})

test("a range adds from and to", () => {
  const sp = new URLSearchParams(boardQuery({ ...base, from: "2026-12-01", to: "2026-12-31" }))
  assert.deepEqual([sp.get("from"), sp.get("to")], ["2026-12-01", "2026-12-31"])
})

test("one patient's board is never another's, nor everyone's", () => {
  const keys = ["p1", "p2", null].map((p) => boardKey("c", "2026-12-28", "laser", p))
  assert.equal(new Set(keys).size, 3)
})
