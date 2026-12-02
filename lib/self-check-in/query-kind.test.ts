import { test } from "node:test"
import assert from "node:assert/strict"

import { selfCheckInQueryParam } from "./query-kind.ts"

test("a 10-digit phone, with or without formatting, is a phone", () => {
  assert.deepEqual(selfCheckInQueryParam("7876978867"), { phone: "7876978867" })
  assert.deepEqual(selfCheckInQueryParam("787-697-8867"), { phone: "7876978867" })
  assert.deepEqual(selfCheckInQueryParam("(787) 697-8867"), { phone: "7876978867" })
})

test("a short numeric record number is a record, not a phone", () => {
  assert.deepEqual(selfCheckInQueryParam("4213"), { record: "4213" })
  assert.deepEqual(selfCheckInQueryParam("103259"), { record: "103259" })
})

test("anything with letters is a record (a phone is only ever digits)", () => {
  assert.deepEqual(selfCheckInQueryParam("R-100"), { record: "R-100" })
})

test("trims surrounding whitespace", () => {
  assert.deepEqual(selfCheckInQueryParam("  787-697-8867  "), { phone: "7876978867" })
  assert.deepEqual(selfCheckInQueryParam("  4213  "), { record: "4213" })
})
