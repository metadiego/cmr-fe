import { test } from "node:test"
import assert from "node:assert/strict"

import { familyRow, mixesCenters, relationText, withoutPatient } from "./family.ts"
import type { FamilyLink } from "../api/patient-family.ts"

const link = (over: Partial<FamilyLink> = {}): FamilyLink => ({
  id: "l1",
  relationLabelKey: "patients.relation.parent",
  other: { id: "p2", firstName: "Ana", lastName: "Prueba", medicalRecordNumber: "1234" },
  otherCenter: false,
  ...over,
})

test("familyRow: name, record and the link to the other record", () => {
  assert.deepEqual(familyRow(link()), {
    name: "Ana Prueba",
    record: "1234",
    href: "/patients/p2",
    otherCenter: false,
  })
})

test("familyRow: missing name parts are skipped; no record is null", () => {
  const r = familyRow(link({ other: { id: "p2", firstName: null, lastName: "Prueba", medicalRecordNumber: null } }))
  assert.equal(r.name, "Prueba")
  assert.equal(r.record, null)
})

test("familyRow: another center has no name and no link", () => {
  assert.deepEqual(familyRow(link({ other: null, otherCenter: true })), {
    name: null,
    record: null,
    href: null,
    otherCenter: true,
  })
})

test("familyRow: a readable other with no name at all has no name but keeps the link", () => {
  const r = familyRow(link({ other: { id: "p2", firstName: null, lastName: null, medicalRecordNumber: "9" } }))
  assert.equal(r.name, null)
  assert.equal(r.href, "/patients/p2")
})

test("relationText: translated when the key exists, else the slug part, never a raw key", () => {
  const has = (k: string) => k === "patients.relation.parent"
  const tr = (k: string) => `T(${k})`
  assert.equal(relationText("patients.relation.parent", has, tr), "T(patients.relation.parent)")
  assert.equal(relationText("patients.relation.great_aunt", has, tr), "great aunt")
  assert.equal(relationText("", has, tr), "")
})

test("withoutPatient: drops the current patient and keeps the order", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }]
  assert.deepEqual(withoutPatient(items, "b"), [{ id: "a" }, { id: "c" }])
  assert.deepEqual(withoutPatient(items, undefined), items)
})

test("mixesCenters: a result list names each row's center only when the rows come from several", () => {
  assert.equal(mixesCenters([]), false)
  assert.equal(mixesCenters([{ clinicId: "c1" }, { clinicId: "c1" }]), false)
  assert.equal(mixesCenters([{ clinicId: "c1" }, { clinicId: "c2" }]), true)
  // a row without a center does not make a second center
  assert.equal(mixesCenters([{ clinicId: "c1" }, { clinicId: null }, {}]), false)
})
