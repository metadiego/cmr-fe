import { test } from "node:test"
import assert from "node:assert/strict"

import { groupByPatient, isPresentWithoutInvoice, type DayConsultation } from "./patient-day.ts"

// "Pacientes sin factura" chip (cmr-be #889, handoff-chip-presentes-sin-factura.md): hasInvoiceOnDay
// copies from consultations only, and isPresentWithoutInvoice counts only who actually showed up.
const consult = (id: string, patientId: string, extra: Partial<DayConsultation> = {}): DayConsultation => ({
  id,
  pacienteId: patientId,
  paciente: patientId,
  estado: "confirmada",
  ...extra,
})

test("groupByPatient copies hasInvoiceOnDay from consultations only", () => {
  const [p] = groupByPatient([], [consult("c", "p1", { estado: "atendida", presente: "2026-12-12T13:00:00Z", hasInvoiceOnDay: true })], [])
  assert.equal(p.consultationInvoiceOnDay, true)
})

test("isPresentWithoutInvoice: counts waiting/triage/in-consultation/attended without an invoice", () => {
  const AT = "2026-12-12T13:00:00Z"
  const waiting = groupByPatient([], [consult("c", "p1", { estado: "presente", presente: AT })], [])[0]
  const triage = groupByPatient([], [consult("c", "p2", { estado: "triage", presente: AT })], [])[0]
  const inConsult = groupByPatient([], [consult("c", "p3", { estado: "en_consulta", presente: AT })], [])[0]
  const attended = groupByPatient([], [consult("c", "p4", { estado: "atendida", presente: AT })], [])[0]
  for (const p of [waiting, triage, inConsult, attended]) assert.equal(isPresentWithoutInvoice(p), true)
})

test("isPresentWithoutInvoice: excludes not-served, booked/confirmed, no-show, cancelled and rescheduled", () => {
  const AT = "2026-12-12T13:00:00Z"
  const booked = groupByPatient([], [consult("c", "p1", { estado: "programada" })], [])[0]
  const confirmed = groupByPatient([], [consult("c", "p2", { estado: "confirmada" })], [])[0]
  const noShow = groupByPatient([], [consult("c", "p3", { estado: "no_show" })], [])[0]
  const cancelled = groupByPatient([], [consult("c", "p4", { estado: "cancelada", presente: AT })], [])[0]
  const rescheduled = groupByPatient([], [consult("c", "p5", { estado: "reprogramada" })], [])[0]
  for (const p of [booked, confirmed, noShow, cancelled, rescheduled]) assert.equal(isPresentWithoutInvoice(p), false)
})

test("isPresentWithoutInvoice: false once the consultation already has an invoice today", () => {
  const AT = "2026-12-12T13:00:00Z"
  const p = groupByPatient([], [consult("c", "p1", { estado: "atendida", presente: AT, hasInvoiceOnDay: true })], [])[0]
  assert.equal(isPresentWithoutInvoice(p), false)
})
