import assert from "node:assert/strict"
import { test } from "node:test"

import { NOT_ABOUT_THE_DAY } from "../api/live-refresh.ts"
import { touchesBoardsOf } from "./board-event.ts"

// The table of docs/specs/patient-desk-live-refresh.md, row by row.
const event = (entity: string, patientId?: string) => ({ entity, status: patientId ? { patientId } : {} })

for (const entity of ["sesion", "disponibilidad", "factura", "panel_notificacion"]) {
  test(`${entity}: only the open patient's, or nobody's in particular`, () => {
    assert.equal(touchesBoardsOf(event(entity, "p1"), "p1"), true)
    assert.equal(touchesBoardsOf(event(entity, "p2"), "p1"), false)
    assert.equal(touchesBoardsOf(event(entity), "p1"), true)
    assert.equal(touchesBoardsOf({ entity }, "p1"), true)
  })
}

test("a consultation is not a row of a service board", () => {
  assert.equal(touchesBoardsOf(event("cita", "p1"), "p1"), false)
})

test("what is not about the day touches no board", () => {
  for (const entity of NOT_ABOUT_THE_DAY) assert.equal(touchesBoardsOf(event(entity), "p1"), false)
})

test("in doubt, reload", () => {
  assert.equal(touchesBoardsOf(event("autoregistro", "p2"), "p1"), true)
  assert.equal(touchesBoardsOf(event("something_new", "p2"), "p1"), true)
})

test("no open patient = every patient is on screen (the one-service viewer)", () => {
  assert.equal(touchesBoardsOf(event("sesion", "p2"), null), true)
})
