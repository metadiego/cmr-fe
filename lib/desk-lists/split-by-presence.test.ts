import { test } from "node:test"
import assert from "node:assert/strict"

import { splitDeskListEntries } from "./split-by-presence.ts"
import type { DeskListPatientEntry } from "@/lib/api/desk-lists"

function entry(patientId: string, inClinic: boolean): DeskListPatientEntry {
  return {
    patientId,
    addedAt: "2026-12-02T08:00:00.000Z",
    addedBy: null,
    centerId: "c1",
    inClinic,
    source: inClinic ? "manual" : "booking",
    bookingId: inClinic ? null : `b-${patientId}`,
    patient: { id: patientId, medicalRecordNumber: null, name: patientId.toUpperCase() },
  }
}

test("splits in-clinic entries (resolved to the board patient) from pharmacy-only entries, keeping BE order", () => {
  const board = [{ patientId: "a", name: "A" }, { patientId: "c", name: "C" }]
  const entries = [entry("a", true), entry("b", false), entry("c", true)]
  const { inClinic, pharmacyOnly } = splitDeskListEntries(entries, board)
  assert.deepEqual(inClinic.map((p) => p.patientId), ["a", "c"])
  assert.deepEqual(pharmacyOnly.map((e) => e.patientId), ["b"])
})

test("an in-clinic entry not (yet) on the board is skipped, not crashed on", () => {
  const board = [{ patientId: "a", name: "A" }]
  const entries = [entry("ghost", true), entry("a", true)]
  const { inClinic } = splitDeskListEntries(entries, board)
  assert.deepEqual(inClinic.map((p) => p.patientId), ["a"])
})

test("no entries -> both groups empty", () => {
  const { inClinic, pharmacyOnly } = splitDeskListEntries([], [{ patientId: "a", name: "A" }])
  assert.deepEqual(inClinic, [])
  assert.deepEqual(pharmacyOnly, [])
})
