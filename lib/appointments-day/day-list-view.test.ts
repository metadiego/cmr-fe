import { test } from "node:test"
import assert from "node:assert/strict"

import type { DayListRow } from "./day-list.ts"
import {
  filterDayListView,
  isConfirmed,
  knownStages,
  nextDaySort,
  sortDayList,
  stageOptions,
} from "./day-list-view.ts"

// Owner, 01-dic-2026 (/scheduling/booked): filter by Estado and by Confirmada, and sort by any column,
// over the rows already loaded.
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
    confirmedAt: null,
    confirmedBy: null,
    confirmedVia: null,
    visit: null,
    centerId: "c1",
    portfolioOwner: null,
    attendedBy: null,
    allowedActions: [],
    cancellation: null,
    ...over,
  }
}

const ids = (rows: DayListRow[]) => rows.map((r) => r.id)

test("confirmed = what the Confirmados card counts: confirmed, confirmed before arriving, or arrived", () => {
  assert.equal(isConfirmed(row({ bookingStatus: "confirmed" })), true)
  assert.equal(
    isConfirmed(
      row({ bookingStatus: "arrived", confirmedAt: "2026-12-01T10:00:00Z" })
    ),
    true
  )
  assert.equal(isConfirmed(row({ bookingStatus: "booked" })), false)
  // Arriving is stronger proof than a confirmation call (owner, 01-dic-2026, cmr-fe ba834e2e).
  assert.equal(isConfirmed(row({ bookingStatus: "arrived" })), true)
  assert.equal(isConfirmed(row({ bookingStatus: "booked", careStatus: "waiting" })), true)
  assert.equal(isConfirmed(row({ bookingStatus: "no_show" })), false)
})

test("the Estado filter keeps the rows whose shown stage is picked (care stage once arrived)", () => {
  const rows = [
    row({ id: "a", bookingStatus: "booked" }),
    row({ id: "b", bookingStatus: "arrived", careStatus: "done" }),
    row({ id: "c", bookingStatus: "confirmed" }),
    row({ id: "d", bookingStatus: null }),
  ]
  assert.deepEqual(
    ids(filterDayListView(rows, { statuses: [], confirmed: null })),
    ["a", "b", "c", "d"]
  )
  assert.deepEqual(
    ids(
      filterDayListView(rows, { statuses: ["booked", "done"], confirmed: null })
    ),
    ["a", "b"]
  )
  // "arrived" is not what row b shows (it shows its care stage), so it is not kept.
  assert.deepEqual(
    ids(filterDayListView(rows, { statuses: ["arrived"], confirmed: null })),
    []
  )
})

test("the Confirmada filter keeps only confirmed, or only not confirmed; combined with Estado = AND", () => {
  const rows = [
    row({ id: "a", bookingStatus: "booked" }),
    row({ id: "b", bookingStatus: "confirmed" }),
    row({
      id: "c",
      bookingStatus: "arrived",
      careStatus: "waiting",
      confirmedAt: "2026-12-01T10:00:00Z",
    }),
  ]
  assert.deepEqual(
    ids(filterDayListView(rows, { statuses: [], confirmed: true })),
    ["b", "c"]
  )
  assert.deepEqual(
    ids(filterDayListView(rows, { statuses: [], confirmed: false })),
    ["a"]
  )
  assert.deepEqual(
    ids(filterDayListView(rows, { statuses: ["waiting"], confirmed: true })),
    ["c"]
  )
})

test("the Estado picker offers the day's stages plus any picked, in lifecycle order", () => {
  const rows = [
    row({ bookingStatus: "cancelled" }),
    row({ bookingStatus: "booked" }),
    row({ bookingStatus: "arrived", careStatus: "done" }),
    row({ bookingStatus: "booked" }),
  ]
  assert.deepEqual(stageOptions(rows, []), ["booked", "done", "cancelled"])
  assert.deepEqual(stageOptions(rows, ["no_show"]), [
    "booked",
    "done",
    "no_show",
    "cancelled",
  ])
})

test("sorting by patient is case- and accent-insensitive; descending reverses; empty goes last both ways", () => {
  const rows = [
    row({ id: "z", patient: { id: "1", name: "zoe" } }),
    row({ id: "n", patient: { id: "2", name: null } }),
    row({ id: "a", patient: { id: "3", name: "Álvaro" } }),
    row({ id: "b", patient: { id: "4", name: "BEATRIZ" } }),
  ]
  assert.deepEqual(ids(sortDayList(rows, { key: "patient", dir: "asc" })), [
    "a",
    "b",
    "z",
    "n",
  ])
  assert.deepEqual(ids(sortDayList(rows, { key: "patient", dir: "desc" })), [
    "z",
    "b",
    "a",
    "n",
  ])
  assert.deepEqual(ids(sortDayList(rows, null)), ["z", "n", "a", "b"])
})

test("records sort as numbers (9332 before 103247); no-time rows go last; ties keep the backend order", () => {
  const rec = (id: string, recordNumber: string | null) =>
    row({ id, patient: { id, name: "x", recordNumber } })
  const rows = [rec("big", "103247"), rec("small", "9332"), rec("none", null)]
  assert.deepEqual(ids(sortDayList(rows, { key: "record", dir: "asc" })), [
    "small",
    "big",
    "none",
  ])

  const timed = [
    row({ id: "t1", time: "10:00" }),
    row({ id: "t0", time: null }),
    row({ id: "t2", time: "07:00" }),
    row({ id: "t3", time: "07:00" }),
  ]
  assert.deepEqual(ids(sortDayList(timed, { key: "time", dir: "desc" })), [
    "t1",
    "t2",
    "t3",
    "t0",
  ])
})

test("status sorts in lifecycle order; clinic sorts by the clinic's name; confirm puts the unconfirmed first, cancelled last", () => {
  const rows = [
    row({ id: "x", bookingStatus: "cancelled", centerId: "c2" }),
    row({ id: "y", bookingStatus: "confirmed", centerId: "c1" }),
    row({ id: "w", bookingStatus: "booked", centerId: "c2" }),
  ]
  assert.deepEqual(ids(sortDayList(rows, { key: "status", dir: "asc" })), [
    "w",
    "y",
    "x",
  ])
  const names = new Map([
    ["c1", "CMR Caguas"],
    ["c2", "CMR Bayamon"],
  ])
  assert.deepEqual(
    ids(sortDayList(rows, { key: "clinic", dir: "asc" }, names)),
    ["x", "w", "y"]
  )
  // The cancelled row is neither to call nor confirmed: it sorts last (review of cmr-fe #179).
  assert.deepEqual(ids(sortDayList(rows, { key: "confirm", dir: "asc" })), [
    "w",
    "y",
    "x",
  ])
})

test("a header click sorts ascending, then descending, then back to the backend order", () => {
  const asc = nextDaySort(null, "time")
  assert.deepEqual(asc, { key: "time", dir: "asc" })
  const desc = nextDaySort(asc, "time")
  assert.deepEqual(desc, { key: "time", dir: "desc" })
  assert.equal(nextDaySort(desc, "time"), null)
  assert.deepEqual(nextDaySort(desc, "patient"), { key: "patient", dir: "asc" })
})

test("the URL keeps the Estado and Confirmada filters", async () => {
  const { parseDayScreenParams, toDayScreenSearch } =
    await import("./day-list.ts")
  const p = parseDayScreenParams(
    new URLSearchParams(
      "date=2026-11-24&status=booked,done,booked&confirmed=0"
    ),
    "2026-11-25"
  )
  assert.deepEqual(p.statuses, ["booked", "done"])
  assert.equal(p.confirmed, false)
  assert.equal(
    parseDayScreenParams(new URLSearchParams("confirmed=1"), "2026-11-25")
      .confirmed,
    true
  )
  assert.equal(
    parseDayScreenParams(new URLSearchParams("confirmed=x"), "2026-11-25")
      .confirmed,
    null
  )
  assert.equal(
    toDayScreenSearch(p),
    "date=2026-11-24&status=booked,done&confirmed=0"
  )
})

test("an unknown stage in the URL is dropped", () => {
  assert.deepEqual(knownStages(["booked", "bogus", "done"]), ["booked", "done"])
})

test("the booked day is the clinic-time day as day/month/year (owner, 01-dic-2026)", async () => {
  const { bookedDay } = await import("./day-list-view.ts")
  // 03:30 UTC on Dec 2 is still Dec 1 at 11:30 p.m. in Puerto Rico (UTC-4).
  assert.equal(bookedDay("2026-12-02T03:30:00Z", "America/Puerto_Rico"), "01/12/2026")
  assert.equal(bookedDay("2026-11-30T16:10:00Z", "America/Puerto_Rico"), "30/11/2026")
  assert.equal(bookedDay(null, "America/Puerto_Rico"), null)
  assert.equal(bookedDay("not a date", "America/Puerto_Rico"), null)
})

test("a phone field holding several numbers splits into one per line", async () => {
  const { splitPhones } = await import("./day-list-view.ts")
  assert.deepEqual(splitPhones("787-217-2233/787-247-6127"), ["787-217-2233", "787-247-6127"])
  assert.deepEqual(splitPhones("787-217-2233 / 787-247-6127, 939-555-0101"), [
    "787-217-2233",
    "787-247-6127",
    "939-555-0101",
  ])
  assert.deepEqual(splitPhones("+17875974125"), ["+17875974125"])
  assert.deepEqual(splitPhones("  "), [])
  assert.deepEqual(splitPhones(null), [])
})

test("Confirmada leaves out cancelled and rescheduled rows, as the Confirmados card does (review)", () => {
  const rows = [
    row({ id: "ok", bookingStatus: "confirmed" }),
    row({ id: "cancelled-was-confirmed", bookingStatus: "cancelled", confirmedAt: "2026-12-01T10:00:00Z" }),
    row({ id: "cancelled", bookingStatus: "cancelled" }),
    row({ id: "rescheduled", bookingStatus: "rescheduled" }),
    row({ id: "to-call", bookingStatus: "booked" }),
  ]
  assert.deepEqual(ids(filterDayListView(rows, { statuses: [], confirmed: true })), ["ok"])
  assert.deepEqual(ids(filterDayListView(rows, { statuses: [], confirmed: false })), ["to-call"])
  // No Confirmada filter: every row stays (Ver canceladas decides about cancelled ones).
  assert.equal(filterDayListView(rows, { statuses: [], confirmed: null }).length, 5)
  // Sorting by Confirmar: the ones to call first, cancelled ones last.
  assert.deepEqual(ids(sortDayList(rows, { key: "confirm", dir: "asc" })).slice(0, 2), ["to-call", "ok"])
})

test("sorting by Tipo: a medical row with no label sorts by its kind, not last (review)", () => {
  const rows = [
    row({ id: "label", typeLabel: "Zeta" }),
    row({ id: "nolabel", typeLabel: null, isNewPatientType: false }),
  ]
  // "followUp" < "Zeta" (accent/case-insensitive compare): the unlabeled row is not forced last.
  assert.deepEqual(ids(sortDayList(rows, { key: "type", dir: "asc" })), ["nolabel", "label"])
})
