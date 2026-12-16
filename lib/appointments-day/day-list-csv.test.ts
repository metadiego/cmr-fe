import { test } from "node:test"
import assert from "node:assert/strict"

import { dayListCsv } from "./day-list-csv.ts"
import type { DayListRow } from "./day-list.ts"

function row(over: Partial<DayListRow> = {}): DayListRow {
  return {
    id: "r1",
    kind: "medical",
    patient: { id: "p1", name: "Ana Pérez", recordNumber: "R-100", phone: "787-697-8867" },
    time: "09:00",
    typeLabel: "Seguimiento",
    isNewPatientType: false,
    serviceName: null,
    bookingStatus: "booked",
    careStatus: null,
    createdBy: { id: "s1", name: "Carla" },
    bookedAt: "2026-11-20T14:30:00Z",
    doctor: { id: "d1", name: "Dr. Diaz" },
    attendedBy: { id: "t1", name: "Tec. Ruiz" },
    confirmedAt: null,
    confirmedBy: null,
    confirmedVia: null,
    visit: null,
    centerId: "c1",
    portfolioOwner: { id: "o1", name: "Olga" },
    allowedActions: [],
    cancellation: null,
    ...over,
  } as DayListRow
}

// A translator that answers its key (and values), so the test reads which label went where.
const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}(${Object.values(values).join(",")})` : key
const stage = (s: string | null) => (s ? `stage:${s}` : "")
const formatBookedAt = (iso: string) => `fmt:${iso}`

test("header first, one line per row, the same columns as the screen", () => {
  const rows = dayListCsv([row()], { t, stage, nowHHmm: null, formatBookedAt })
  assert.deepEqual(rows, [
    [
      "col.time",
      "col.record",
      "col.patient",
      "col.phone",
      "col.type",
      "col.attendedBy",
      "col.bookedBy",
      "bookedBy.label",
      "col.bookedAt",
      "col.status",
      "csv.confirmation",
      "col.cancellationReason",
    ],
    [
      "09:00",
      "R-100",
      "Ana Pérez",
      "787-697-8867",
      "Seguimiento",
      "Tec. Ruiz",
      "Olga",
      "Carla",
      "fmt:2026-11-20T14:30:00Z",
      "stage:booked",
      "",
      "",
    ],
  ])
})

test("a clinic column only when the list covers several clinics", () => {
  const names = new Map([["c1", "CMR Caguas"]])
  const [head, line] = dayListCsv([row()], { t, stage, nowHHmm: null, clinicNames: names, formatBookedAt })
  assert.equal(head[1], "col.clinic")
  assert.equal(line[1], "CMR Caguas")
})

test("empty values: no time, no record, no owner, no type label, no attendedBy, never agendada", () => {
  const [, line] = dayListCsv(
    [
      row({
        time: null,
        patient: { id: "p2", name: null },
        portfolioOwner: null,
        createdBy: null,
        attendedBy: null,
        bookedAt: null,
        kind: "service",
        serviceName: null,
      }),
    ],
    { t, stage, nowHHmm: null, formatBookedAt }
  )
  assert.deepEqual(line, ["", "", "", "", "type.therapy", "", "noPortfolio", "", "", "stage:booked", "", ""])
})

test("late rows say so; confirmation says how", () => {
  const [, late] = dayListCsv([row({ time: "08:00" })], { t, stage, nowHHmm: "08:30", formatBookedAt })
  assert.equal(late[9], "stage:booked · status.late")
  const [, byPerson] = dayListCsv(
    [row({ bookingStatus: "confirmed", confirmedVia: "person", confirmedBy: { id: "k", name: "Kim" } })],
    { t, stage, nowHHmm: null, formatBookedAt }
  )
  assert.equal(byPerson[10], "status.confirmedBy(Kim)")
  const [, bySheet] = dayListCsv(
    [row({ bookingStatus: "confirmed", confirmedVia: "bridge" })],
    { t, stage, nowHHmm: null, formatBookedAt }
  )
  assert.equal(bySheet[10], "status.confirmedSheet")
})

test("the phone (E.164 from the BE) is written as staff read it", () => {
  const patient = { id: "p1", name: "Ana Pérez", recordNumber: "R-100", phone: "+17876978867" }
  const [, line] = dayListCsv([row({ patient } as Partial<DayListRow>)], { t, stage, nowHHmm: null, formatBookedAt })
  assert.equal(line[3], "(787) 697-8867")
})

test("cancellation reason column: who, when, why — raw reason as a fallback when nothing resolves it", () => {
  const formatCancelledAt = (iso: string) => `cfmt:${iso}`
  const [, line] = dayListCsv(
    [
      row({
        bookingStatus: "cancelled",
        cancellation: { reason: "VA PARA BAY", byName: "Ada", at: "2026-12-16T10:00:00Z" },
      }),
    ],
    { t, stage, nowHHmm: null, formatBookedAt, formatCancelledAt }
  )
  assert.equal(line[11], "Ada · cfmt:2026-12-16T10:00:00Z · VA PARA BAY")
})

test("cancellation reason column: no name → system, no reason → noReason key", () => {
  const [, line] = dayListCsv(
    [row({ bookingStatus: "cancelled", cancellation: { reason: null, byName: null, at: "2026-12-16T10:00:00Z" } })],
    { t, stage, nowHHmm: null, formatBookedAt }
  )
  assert.equal(line[11], "status.system · status.noReason")
})

test("cancellation reason that is itself an i18n key goes through resolveReason", () => {
  const [, line] = dayListCsv(
    [row({ bookingStatus: "rescheduled", cancellation: { reason: "appointments.reason.releasedToReopen", byName: null, at: "2026-12-16T10:00:00Z" } })],
    { t, stage, nowHHmm: null, formatBookedAt, resolveReason: (r) => `resolved:${r}` }
  )
  assert.equal(line[11], "status.system · resolved:appointments.reason.releasedToReopen")
})

test("not cancelled: the column is empty", () => {
  const [, line] = dayListCsv([row()], { t, stage, nowHHmm: null, formatBookedAt })
  assert.equal(line[11], "")
})

test("a stray cancellation on a booked/arrived row never shows (bookingStatus rules, not the field alone)", () => {
  const [, line] = dayListCsv(
    [row({ bookingStatus: "arrived", cancellation: { reason: "VA PARA BAY", byName: "Ada", at: "2026-12-16T10:00:00Z" } })],
    { t, stage, nowHHmm: null, formatBookedAt }
  )
  assert.equal(line[11], "")
})
