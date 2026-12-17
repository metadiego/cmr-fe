import { test } from "node:test"
import assert from "node:assert/strict"

import { genericEventDiff } from "./evento-diff.ts"

const humanize = (k: string) => `H:${k}`

test("one row per changed key, humanized label", () => {
  const rows = genericEventDiff({ antes: { warehouseId: "a", qty: 1 }, despues: { warehouseId: "b", qty: 1 } }, humanize)
  assert.deepEqual(rows, [{ label: "H:warehouseId", from: "a", to: "b" }])
})

test("a key only in despues (new field) still shows, from is —", () => {
  const rows = genericEventDiff({ despues: { reason: "roto" } }, humanize)
  assert.deepEqual(rows, [{ label: "H:reason", from: "—", to: "roto" }])
})

test("null/undefined payload: no rows", () => {
  assert.deepEqual(genericEventDiff(null, humanize), [])
  assert.deepEqual(genericEventDiff(undefined, humanize), [])
  assert.deepEqual(genericEventDiff({}, humanize), [])
})

test("an object value is shown as JSON, not [object Object]", () => {
  const rows = genericEventDiff({ antes: { foo: { a: 1 } }, despues: { foo: { a: 2 } } }, humanize)
  assert.deepEqual(rows, [{ label: "H:foo", from: '{"a":1}', to: '{"a":2}' }])
})
