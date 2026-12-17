import { test } from "node:test"
import assert from "node:assert/strict"

import { isCallCenterNoAccess } from "./callcenter-access.ts"

// cmr-be be#910: a person holding the call-center key in NO center gets 403 with this labelKey
// instead of an empty list; the screen says so once, not one error per panel.
test("isCallCenterNoAccess: the BE's 403 callcenter.no_access", () => {
  assert.equal(
    isCallCenterNoAccess({ status: 403, labelKey: "callcenter.no_access" }),
    true
  )
})

test("isCallCenterNoAccess: any other error, or none, is not it", () => {
  assert.equal(
    isCallCenterNoAccess({ status: 403, labelKey: "auth.forbidden" }),
    false
  )
  assert.equal(isCallCenterNoAccess(new Error("callcenter.no_access")), false)
  assert.equal(isCallCenterNoAccess(undefined), false)
  assert.equal(isCallCenterNoAccess(null), false)
})
