import { test } from "node:test"
import assert from "node:assert/strict"

import {
  addRow,
  formatPhone,
  hasPhone,
  incompleteRows,
  markPrimary,
  phoneCaption,
  phoneNumbers,
  phonesPayload,
  removeRow,
  refusedPhoneIndex,
  rowKeyAtPayloadIndex,
  rowsFromPhones,
  stillRefused,
  updateRow,
  type PhoneRow,
} from "./phone-list.ts"
import { ApiError } from "../api/types.ts"

// A patient's phone list in the form (cmr-be docs/specs/callcenter-redesign.md §1): any number of
// numbers, exactly one primary, an optional label and a WhatsApp flag each.

const stored = [
  { id: "a", number: "+17875551234", label: "mobile" as const, whatsapp: true, primary: true },
  { id: "b", number: "+17875552000", label: "home" as const, whatsapp: false, primary: false },
  { id: "c", number: "+34600123456", label: null, whatsapp: false, primary: false },
]

test("rowsFromPhones: a North American number is edited as its 10 digits, a foreign one as stored", () => {
  const rows = rowsFromPhones(stored)
  assert.deepEqual(
    rows.map((r) => [r.number, r.national, r.label, r.whatsapp, r.primary]),
    [
      ["7875551234", true, "mobile", true, true],
      ["7875552000", true, "home", false, false],
      ["+34600123456", false, null, false, false],
    ]
  )
  assert.equal(new Set(rows.map((r) => r.key)).size, 3)
})

test("rowsFromPhones: no phones gives one empty primary row to type in", () => {
  const rows = rowsFromPhones(undefined)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].number, "")
  assert.equal(rows[0].primary, true)
  assert.equal(rows[0].national, true)
})

test("addRow: a new empty North American row, not primary when there is one", () => {
  const rows = addRow(rowsFromPhones(stored))
  const last = rows[rows.length - 1]
  assert.equal(rows.length, 4)
  assert.equal(last.number, "")
  assert.equal(last.primary, false)
  assert.equal(last.national, true)
  assert.equal(new Set(rows.map((r) => r.key)).size, 4)
})

test("removeRow: removing the primary makes the first remaining one primary", () => {
  const rows = rowsFromPhones(stored)
  const next = removeRow(rows, rows[0].key)
  assert.deepEqual(next.map((r) => [r.number, r.primary]), [
    ["7875552000", true],
    ["+34600123456", false],
  ])
})

test("removeRow: removing the last row leaves one empty primary row", () => {
  const rows = rowsFromPhones([stored[0]])
  const next = removeRow(rows, rows[0].key)
  assert.equal(next.length, 1)
  assert.equal(next[0].number, "")
  assert.equal(next[0].primary, true)
})

test("markPrimary: exactly one primary", () => {
  const rows = rowsFromPhones(stored)
  const next = markPrimary(rows, rows[2].key)
  assert.deepEqual(next.map((r) => r.primary), [false, false, true])
})

test("updateRow: changes only that row", () => {
  const rows = rowsFromPhones(stored)
  const next = updateRow(rows, rows[1].key, { whatsapp: true, label: "work" })
  assert.equal(next[1].whatsapp, true)
  assert.equal(next[1].label, "work")
  assert.deepEqual(next[0], rows[0])
})

test("phonesPayload: blank rows are left out; the rest go as typed with their flags", () => {
  const rows: PhoneRow[] = [
    ...rowsFromPhones(stored),
    { key: "n", number: "  ", label: null, whatsapp: false, primary: false, national: true },
  ]
  assert.deepEqual(phonesPayload(rows), [
    { number: "7875551234", label: "mobile", whatsapp: true, primary: true },
    { number: "7875552000", label: "home", whatsapp: false, primary: false },
    { number: "+34600123456", label: null, whatsapp: false, primary: false },
  ])
})

test("phonesPayload: a blank primary row leaves no primary marked (the backend takes the first)", () => {
  const rows = addRow(rowsFromPhones(undefined))
  const filled = updateRow(rows, rows[1].key, { number: "9395550000" })
  assert.deepEqual(phonesPayload(filled), [{ number: "9395550000", label: null, whatsapp: false, primary: false }])
})

test("hasPhone: at least one row with a number", () => {
  assert.equal(hasPhone(rowsFromPhones(undefined)), false)
  assert.equal(hasPhone(rowsFromPhones(stored)), true)
})

test("incompleteRows: a North American row with some digits but not ten", () => {
  const rows = addRow(rowsFromPhones(stored))
  const typing = updateRow(rows, rows[3].key, { number: "78755" })
  assert.deepEqual(incompleteRows(typing), [rows[3].key])
  assert.deepEqual(incompleteRows(rowsFromPhones(stored)), [])
})

test("rowKeyAtPayloadIndex: the backend's index counts only the rows sent", () => {
  const rows: PhoneRow[] = [
    { key: "blank", number: "", label: null, whatsapp: false, primary: true, national: true },
    ...rowsFromPhones(stored),
  ]
  assert.equal(rowKeyAtPayloadIndex(rows, 0), rows[1].key)
  assert.equal(rowKeyAtPayloadIndex(rows, 2), rows[3].key)
  assert.equal(rowKeyAtPayloadIndex(rows, 9), null)
})

test("phoneNumbers: the typed numbers, blanks left out", () => {
  assert.deepEqual(phoneNumbers(rowsFromPhones(stored)), ["7875551234", "7875552000", "+34600123456"])
})

test("formatPhone: a North American number as (787) 555-1234, anything else as stored", () => {
  assert.equal(formatPhone("+17875551234"), "(787) 555-1234")
  assert.equal(formatPhone("+34600123456"), "+34600123456")
  assert.equal(formatPhone("787-555-1234"), "787-555-1234")
  assert.equal(formatPhone(null), null)
  assert.equal(formatPhone(""), null)
})

test("stillRefused: the refused row stays marked until its number changes or it is removed", () => {
  const rows = rowsFromPhones(stored)
  const key = rows[1].key
  assert.equal(stillRefused(rows, updateRow(rows, rows[0].key, { whatsapp: false }), key), key)
  assert.equal(stillRefused(rows, updateRow(rows, key, { label: "work" }), key), key)
  assert.equal(stillRefused(rows, updateRow(rows, key, { number: "7875552001" }), key), null)
  assert.equal(stillRefused(rows, removeRow(rows, key), key), null)
  assert.equal(stillRefused(rows, rows, null), null)
})

test("refusedPhoneIndex: the entry a PATIENT_PHONE_INVALID names, else null", () => {
  const refused = new ApiError("PATIENT_PHONE_INVALID", "Phone 2 is not a phone number.", 400, undefined, "patients.phoneInvalid", {
    index: 1,
    value: "N/A",
  })
  assert.equal(refusedPhoneIndex(refused), 1)
  assert.equal(refusedPhoneIndex(new ApiError("PATIENT_PHONE_INVALID", "x", 400)), null)
  assert.equal(refusedPhoneIndex(new ApiError("VALIDATION_ERROR", "x", 400, undefined, undefined, { index: 1 })), null)
  assert.equal(refusedPhoneIndex(new Error("x")), null)
})

test("phoneCaption: its type (or «phone»), then primary and WhatsApp when they apply", () => {
  const t = (k: string) => `<${k}>`
  assert.equal(phoneCaption(stored[0], t), "<phoneList.labels.mobile> · <phoneList.primary> · <whatsapp>")
  assert.equal(phoneCaption(stored[1], t), "<phoneList.labels.home>")
  assert.equal(phoneCaption(stored[2], t), "<phone>")
})
