import { test } from "node:test"
import assert from "node:assert/strict"

import { bookableBalanceParts, bookedCount, serviceBalanceLabel, toBookCount } from "./service-balance.ts"
import type { Sesion } from "../api/frontdesk.ts"

function sesion(over: Record<string, unknown>): Sesion {
  return {
    id: "s1",
    serviceId: "sv1",
    date: "2026-11-30",
    time: "07:00:00",
    status: "pendiente",
    ...over,
  } as unknown as Sesion
}

test("bookedCount: a future, not-attended, not-cancelled session is booked", () => {
  assert.equal(bookedCount([sesion({})], "2026-11-28"), 1)
})

test("bookedCount: today counts, yesterday does not", () => {
  assert.equal(bookedCount([sesion({ date: "2026-11-28" })], "2026-11-28"), 1)
  assert.equal(bookedCount([sesion({ date: "2026-11-27" })], "2026-11-28"), 0)
})

test("bookedCount: an auto-present same-day visit is booked, not used (status stays pendiente/presente)", () => {
  assert.equal(bookedCount([sesion({ date: "2026-11-28", status: "presente" })], "2026-11-28"), 1)
})

test("bookedCount: attended or cancelled sessions never count", () => {
  assert.equal(bookedCount([sesion({ status: "asistido" })], "2026-11-28"), 0)
  assert.equal(bookedCount([sesion({ status: "cancelada" })], "2026-11-28"), 0)
})

test("bookedCount: mixed list only counts the live upcoming ones", () => {
  const sessions = [
    sesion({ date: "2026-11-30", status: "pendiente" }),
    sesion({ date: "2026-11-25", status: "asistido" }),
    sesion({ date: "2026-12-05", status: "cancelada" }),
  ]
  assert.equal(bookedCount(sessions, "2026-11-28"), 1)
})

test("toBookCount: pending minus booked", () => {
  assert.equal(toBookCount(3, 1), 2)
})

test("toBookCount: never negative", () => {
  assert.equal(toBookCount(1, 3), 0)
  assert.equal(toBookCount(0, 0), 0)
})

test("bookableBalanceParts: recovers 'used' from bought/booked/bookable (owner's ESWT case)", () => {
  // Bought 3, 1 already booked (today's pending visit), 2 still bookable — nothing used yet.
  assert.deepEqual(bookableBalanceParts(3, 1, 2), { purchased: 3, used: 0, booked: 1, toBook: 2 })
})

test("bookableBalanceParts: used shows once sessions have actually been attended", () => {
  assert.deepEqual(bookableBalanceParts(5, 1, 1), { purchased: 5, used: 3, booked: 1, toBook: 1 })
})

test("bookableBalanceParts: used never negative even if the source numbers are inconsistent", () => {
  assert.deepEqual(bookableBalanceParts(2, 1, 3), { purchased: 2, used: 0, booked: 1, toBook: 3 })
})

const t = (key: string, values?: Record<string, number>) =>
  key === "remaining"
    ? `quedan ${values?.n}`
    : key === "balance"
      ? `${values?.purchased} compradas · ${values?.used} usadas · ${values?.booked} agendadas · ${values?.toBook} por agendar`
      : `${values?.purchased} compradas · ${values?.used} usadas · ${values?.toBook} por agendar`

test("serviceBalanceLabel: no parts yet (source hasn't sent purchased/used) falls back to the bare count", () => {
  assert.equal(serviceBalanceLabel(t, null, 2), "quedan 2")
})

test("serviceBalanceLabel: the owner's ESWT case — never a bare 'quedan 2' once parts are known", () => {
  assert.equal(
    serviceBalanceLabel(t, { purchased: 3, used: 0, booked: 1, toBook: 2 }, 2),
    "3 compradas · 0 usadas · 1 agendadas · 2 por agendar",
  )
})

test("serviceBalanceLabel: nothing booked yet drops the 'agendadas' segment", () => {
  assert.equal(
    serviceBalanceLabel(t, { purchased: 3, used: 1, booked: 0, toBook: 2 }, 2),
    "3 compradas · 1 usadas · 2 por agendar",
  )
})
