import { test } from "node:test"
import assert from "node:assert/strict"

import { selfCheckInSummaryKind } from "./items-summary.ts"

test("only medical items -> 'medical'", () => {
  assert.equal(selfCheckInSummaryKind([{ kind: "medical" }]), "medical")
})

test("only service items -> 'service'", () => {
  assert.equal(selfCheckInSummaryKind([{ kind: "service" }, { kind: "service" }]), "service")
})

test("both kinds present -> 'both'", () => {
  assert.equal(selfCheckInSummaryKind([{ kind: "medical" }, { kind: "service" }]), "both")
})

test("no items -> null (the caller's 'nothingToday' case, not this function's concern)", () => {
  assert.equal(selfCheckInSummaryKind([]), null)
})
