import { test } from "node:test"
import assert from "node:assert/strict"

import {
  duplicateCheckInput,
  duplicateCheckKey,
  duplicateConflict,
  guardPayload,
  mergeAnswers,
  missingRelations,
  moreCount,
} from "./duplicate-guard.ts"
import { ApiError } from "../api/types.ts"
import type { DuplicateMatch } from "../api/patient-duplicates.ts"
import type { FormState } from "../../components/clientes/paciente-form-model.ts"

// The model module imports through the "@/" alias at runtime, which node --test cannot resolve.
const EMPTY: FormState = {
  nombres: "",
  apellidos: "",
  idType: "",
  docId: "",
  sexo: "",
  fechaNacimiento: "",
  nacionalidad: "",
  telefono: "",
  whatsapp: "",
  email: "",
  direccion: "",
  zipcode: "",
  record: "",
  aseguradora: "",
  medicoId: "",
}

const match = (id: string, rule: DuplicateMatch["rule"]): DuplicateMatch => ({
  id,
  firstName: "ANA",
  lastName: "TEST",
  medicalRecordNumber: null,
  dateOfBirth: null,
  phoneLast4: "0101",
  rule,
  strength: null,
})

const conflict = (code: string, data: Record<string, unknown>, status = 409) =>
  new ApiError(code, "x", status, undefined, undefined, { code, ...data })

test("duplicateConflict reads the three 409 codes", () => {
  for (const [code, kind] of [
    ["PATIENT_DUPLICATE", "refused"],
    ["PATIENT_NEEDS_FAMILY_LINK", "needs-link"],
    ["PATIENT_POSSIBLE_DUPLICATE", "possible"],
  ] as const) {
    const m = [match("a", "refuse")]
    assert.deepEqual(
      duplicateConflict(conflict(code, { matches: m, total: 14 })),
      {
        code: kind,
        matches: m,
        total: 14,
      }
    )
  }
})

test("duplicateConflict ignores anything else", () => {
  assert.equal(duplicateConflict(new Error("boom")), null)
  assert.equal(duplicateConflict(null), null)
  // other status
  assert.equal(
    duplicateConflict(conflict("PATIENT_DUPLICATE", { matches: [] }, 400)),
    null
  )
  // other 409 code
  assert.equal(
    duplicateConflict(conflict("PACIENTE_RECORD_DUPLICADO", { matches: [] })),
    null
  )
  // matches not an array
  assert.equal(
    duplicateConflict(conflict("PATIENT_DUPLICATE", { matches: "x" })),
    null
  )
  assert.equal(duplicateConflict(conflict("PATIENT_DUPLICATE", {})), null)
})

test("duplicateConflict falls back to matches.length when total is missing", () => {
  const m = [match("a", "refuse"), match("b", "refuse")]
  assert.equal(
    duplicateConflict(conflict("PATIENT_DUPLICATE", { matches: m }))?.total,
    2
  )
})

test("duplicateCheckInput is null with nothing to check", () => {
  assert.equal(duplicateCheckInput(EMPTY), null)
  assert.equal(
    duplicateCheckInput({
      ...EMPTY,
      nombres: "  ",
      telefono: " ",
      whatsapp: "",
    }),
    null
  )
  // date and sex alone are not enough
  assert.equal(
    duplicateCheckInput({
      ...EMPTY,
      fechaNacimiento: "1980-01-01",
      sexo: "femenino",
    }),
    null
  )
})

test("duplicateCheckInput maps the form to the API names and omits blanks", () => {
  assert.deepEqual(
    duplicateCheckInput(
      {
        ...EMPTY,
        nombres: " Ana ",
        apellidos: "Test",
        fechaNacimiento: "1980-05-01",
        sexo: "femenino",
        telefono: "787 555 0101",
        whatsapp: " ",
      },
      "p1"
    ),
    {
      patientId: "p1",
      firstName: "Ana",
      lastName: "Test",
      dateOfBirth: "1980-05-01",
      sex: "femenino",
      phone: "787 555 0101",
    }
  )
})

test("duplicateCheckInput: a phone alone, or one name alone, is enough", () => {
  assert.deepEqual(duplicateCheckInput({ ...EMPTY, whatsapp: "7875550102" }), {
    whatsapp: "7875550102",
  })
  assert.deepEqual(duplicateCheckInput({ ...EMPTY, apellidos: "Test" }), {
    lastName: "Test",
  })
})

test("duplicateCheckKey is stable and tells inputs and tenants apart", () => {
  const a = { firstName: "Ana", lastName: "Test" }
  const same = { lastName: "Test", firstName: "Ana" }
  assert.equal(duplicateCheckKey(a, "c1"), duplicateCheckKey(same, "c1"))
  assert.notEqual(duplicateCheckKey(a, "c1"), duplicateCheckKey(a, "c2"))
  assert.notEqual(
    duplicateCheckKey(a, "c1"),
    duplicateCheckKey({ ...a, phone: "1" }, "c1")
  )
  assert.notEqual(duplicateCheckKey(a, undefined), duplicateCheckKey(a, "c1"))
})

test("moreCount never goes negative", () => {
  assert.equal(moreCount(14, 10), 4)
  assert.equal(moreCount(3, 10), 0)
  assert.equal(moreCount(10, 10), 0)
})

test("mergeAnswers unions acknowledgements without repeats", () => {
  const out = mergeAnswers(
    { acknowledged: ["a", "b"], links: [] },
    { acknowledged: ["b", "c"], links: [] }
  )
  assert.deepEqual(out.acknowledged, ["a", "b", "c"])
})

test("mergeAnswers: a later link for the same patient replaces the earlier one", () => {
  const out = mergeAnswers(
    {
      acknowledged: [],
      links: [
        { relatedPatientId: "p1", relationTypeId: "r1" },
        { relatedPatientId: "p2", relationTypeId: "r1" },
      ],
    },
    {
      acknowledged: [],
      links: [{ relatedPatientId: "p1", relationTypeId: "r2" }],
    }
  )
  assert.deepEqual(out.links, [
    { relatedPatientId: "p1", relationTypeId: "r2" },
    { relatedPatientId: "p2", relationTypeId: "r1" },
  ])
})

test("mergeAnswers does not mutate its inputs", () => {
  const prev = { acknowledged: ["a"], links: [] }
  mergeAnswers(prev, { acknowledged: ["b"], links: [] })
  assert.deepEqual(prev, { acknowledged: ["a"], links: [] })
})

test("guardPayload omits empty arrays", () => {
  assert.deepEqual(guardPayload({ acknowledged: [], links: [] }), {})
  assert.deepEqual(guardPayload({ acknowledged: ["a"], links: [] }), {
    acknowledgedPatientIds: ["a"],
  })
  const links = [{ relatedPatientId: "p", relationTypeId: "r" }]
  assert.deepEqual(guardPayload({ acknowledged: [], links }), {
    familyLinks: links,
  })
})

test("missingRelations keeps needs-family-link matches with no link", () => {
  const ms = [
    match("a", "needs-family-link"),
    match("b", "needs-family-link"),
    match("c", "warn-phone"),
    match("d", "refuse"),
  ]
  const out = missingRelations(ms, [
    { relatedPatientId: "a", relationTypeId: "r" },
  ])
  assert.deepEqual(
    out.map((m) => m.id),
    ["b"]
  )
  assert.deepEqual(
    missingRelations(ms, []).map((m) => m.id),
    ["a", "b"]
  )
})
