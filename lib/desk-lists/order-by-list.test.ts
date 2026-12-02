import { test } from "node:test"
import assert from "node:assert/strict"

import { orderPatientsByDeskList } from "./order-by-list.ts"

test("orders patients to match the desk list's own order, not the board's", () => {
  const patients = [{ patientId: "a", name: "A" }, { patientId: "b", name: "B" }, { patientId: "c", name: "C" }]
  assert.deepEqual(
    orderPatientsByDeskList(patients, ["c", "a"]).map((p) => p.patientId),
    ["c", "a"],
  )
})

test("drops a desk-list patientId the board doesn't currently have (no crash, just skipped)", () => {
  const patients = [{ patientId: "a", name: "A" }]
  assert.deepEqual(
    orderPatientsByDeskList(patients, ["ghost", "a"]).map((p) => p.patientId),
    ["a"],
  )
})

test("empty orderedIds -> empty result", () => {
  const patients = [{ patientId: "a", name: "A" }]
  assert.deepEqual(orderPatientsByDeskList(patients, []), [])
})
