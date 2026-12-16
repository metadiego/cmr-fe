import { test } from "node:test"
import assert from "node:assert/strict"

import { filterDayListBySearch, matchesDaySearch, type DayListRow } from "./day-list.ts"

// Owner, 01-dic-2026 (/scheduling/booked): a finder over the rows already loaded, by name, phone or
// record (cmr-be #784 adds patient.phone to GET appointments/day). Split out of day-list.test.ts to
// stay under the 600-line ceiling (eslint.config.mjs).
function row(over: Partial<DayListRow> = {}): DayListRow {
  return {
    id: "r1",
    kind: "medical",
    patient: { id: "p1", name: "Ana Pérez" },
    time: "09:00",
    typeLabel: "Seguimiento",
    isNewPatientType: false,
    serviceName: null,
    bookingStatus: "booked",
    careStatus: null,
    createdBy: null,
    bookedAt: null,
    doctor: null,
    attendedBy: null,
    confirmedAt: null,
    confirmedBy: null,
    confirmedVia: null,
    visit: null,
    centerId: "c1",
    portfolioOwner: null,
    allowedActions: [],
    cancellation: null,
    ...over,
  }
}

test("search: name is case-insensitive, substring", () => {
  const r = row({ patient: { id: "p1", name: "Isabelo Rosario Barrada" } })
  assert.equal(matchesDaySearch(r, "rosario"), true)
  assert.equal(matchesDaySearch(r, "ROSARIO"), true)
  assert.equal(matchesDaySearch(r, "quintana"), false)
})

test("search: record number matches as a substring too", () => {
  const r = row({ patient: { id: "p1", name: "Ana Pérez", recordNumber: "R-100" } })
  assert.equal(matchesDaySearch(r, "r-100"), true)
  assert.equal(matchesDaySearch(r, "999"), false)
})

test("search: phone compares digits only, formatting ignored either side", () => {
  const r = row({ patient: { id: "p1", name: "Isabelo", phone: "787-697-8867" } })
  assert.equal(matchesDaySearch(r, "7876978867"), true)
  assert.equal(matchesDaySearch(r, "787-697-8867"), true)
  assert.equal(matchesDaySearch(r, "6978867"), true)
  assert.equal(matchesDaySearch(r, "787-697-0000"), false)
})

test("search: an empty query, or a patient missing the field, never matches by accident", () => {
  const r = row({ patient: { id: "p1", name: "Ana" } })
  assert.equal(matchesDaySearch(r, ""), true)
  assert.equal(matchesDaySearch(r, "   "), true)
  assert.equal(matchesDaySearch(r, "7876978867"), false)
})

test("filterDayListBySearch: keeps only the matching rows, in order", () => {
  const rows = [
    row({ id: "a", patient: { id: "p1", name: "Isabelo Rosario Barrada", phone: "787-697-8867" } }),
    row({ id: "b", patient: { id: "p2", name: "Carla Soto" } }),
  ]
  assert.deepEqual(filterDayListBySearch(rows, "rosario").map((r) => r.id), ["a"])
  assert.deepEqual(filterDayListBySearch(rows, "").map((r) => r.id), ["a", "b"])
})
