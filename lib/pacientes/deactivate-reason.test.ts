import { test } from "node:test"
import assert from "node:assert/strict"

import { deactivatePath, leavesRecord } from "./deactivate-reason.ts"

test("deceased sends ?reason=deceased; other is the plain DELETE", () => {
  assert.equal(deactivatePath("p1", "deceased"), "/patients/p1?reason=deceased")
  assert.equal(deactivatePath("p1", "other"), "/patients/p1")
})

test("only a plain deactivation leaves the record", () => {
  assert.equal(leavesRecord("deceased"), false)
  assert.equal(leavesRecord("other"), true)
})
