import { test } from "node:test"
import assert from "node:assert/strict"

import {
  acknowledgeAll,
  activeRelations,
  duplicateCheckInput,
  duplicateCheckKey,
  duplicateConflict,
  GUARD_EMPTY,
  guardBlock,
  guardIdentity,
  guardReducer,
  guardView,
  guardPayload,
  isMaskedMatch,
  liveCheckRequest,
  matchActions,
  matchCenter,
  matchTitle,
  mergeAnswers,
  missingRelations,
  moreCount,
  phoneTail,
} from "./duplicate-guard.ts"
import type { RelationType } from "../api/patient-family.ts"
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
  centerId: "center-here",
  centerName: "CMR Here",
  otherCenter: false,
})

// A match in a center the user cannot read: the BE nulls name, record and birth date.
const masked = (
  id: string,
  rule: DuplicateMatch["rule"],
  over: Partial<DuplicateMatch> = {}
): DuplicateMatch => ({
  ...match(id, rule),
  firstName: null,
  lastName: null,
  medicalRecordNumber: null,
  dateOfBirth: null,
  centerId: "center-other",
  centerName: "CMR Otherton",
  otherCenter: true,
  ...over,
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

test("duplicateCheckInput adds centerIds only when given and non-empty", () => {
  const form = { ...EMPTY, nombres: "Ana" }
  assert.deepEqual(duplicateCheckInput(form, undefined, ["c1"]), {
    firstName: "Ana",
    centerIds: ["c1"],
  })
  assert.deepEqual(duplicateCheckInput(form, undefined, []), {
    firstName: "Ana",
  })
  assert.deepEqual(duplicateCheckInput(form, "p1", undefined), {
    patientId: "p1",
    firstName: "Ana",
  })
  // a center alone is still nothing to check
  assert.equal(duplicateCheckInput(EMPTY, undefined, ["c1"]), null)
})

test("duplicateCheckKey ignores undefined entries", () => {
  const a = { firstName: "Ana" }
  assert.equal(
    duplicateCheckKey(a, "c1"),
    duplicateCheckKey({ ...a, patientId: undefined, phone: undefined }, "c1")
  )
})

test("liveCheckRequest: no tenant, no check", () => {
  const form = { ...EMPTY, nombres: "Ana", telefono: "7875550101" }
  assert.equal(
    liveCheckRequest({ form, tenant: undefined, sessionHasCenter: true }),
    null
  )
  assert.equal(
    liveCheckRequest({ form, tenant: "", sessionHasCenter: false }),
    null
  )
  assert.equal(
    liveCheckRequest({ form: EMPTY, tenant: "c1", sessionHasCenter: true }),
    null
  )
})

test("liveCheckRequest sends centerIds = [tenant] only when the session has no active center", () => {
  const form = { ...EMPTY, nombres: "Ana" }
  const withCenter = liveCheckRequest({ form, tenant: "c1", sessionHasCenter: true })
  assert.deepEqual(withCenter?.input, { firstName: "Ana" })
  const without = liveCheckRequest({ form, tenant: "c1", sessionHasCenter: false })
  assert.deepEqual(without?.input, { firstName: "Ana", centerIds: ["c1"] })
  // the key follows the tenant
  const other = liveCheckRequest({ form, tenant: "c2", sessionHasCenter: true })
  assert.notEqual(withCenter?.key, other?.key)
})

test("liveCheckRequest on an edit: sends patientId, runs only when a name or a phone changed (BE changesGuardedFields)", () => {
  const initial = {
    ...EMPTY,
    nombres: "Ana",
    apellidos: "Test",
    telefono: "7875550101",
    fechaNacimiento: "1980-01-01",
    sexo: "femenino" as const,
    email: "a@example.test",
  }
  const edit = (form: FormState) =>
    liveCheckRequest({ form, initial, patientId: "p1", tenant: "c1", sessionHasCenter: true })
  // nothing the BE guards on an edit: email, record, birth date, sex
  assert.equal(edit({ ...initial, email: "b@example.test", record: "99" }), null)
  assert.equal(edit({ ...initial, fechaNacimiento: "1981-02-02" }), null)
  assert.equal(edit({ ...initial, sexo: "masculino" }), null)
  // a name with other spacing is the same name
  assert.equal(edit({ ...initial, nombres: " Ana ", apellidos: "Test  " }), null)
  // the same phone written another way, or moved to the other field, is the same phone set
  assert.equal(edit({ ...initial, telefono: "(787) 555-0101" }), null)
  assert.equal(edit({ ...initial, telefono: "", whatsapp: "+1 787 555 0101" }), null)
  // a filler number is no phone: adding one changes nothing
  assert.equal(edit({ ...initial, whatsapp: "0000000000" }), null)
  const changed = edit({ ...initial, telefono: "7875550199" })
  assert.deepEqual(changed?.input, {
    patientId: "p1",
    firstName: "Ana",
    lastName: "Test",
    dateOfBirth: "1980-01-01",
    sex: "femenino",
    phone: "7875550199",
  })
  assert.ok(edit({ ...initial, apellidos: "Test Jr" }))
  assert.ok(edit({ ...initial, whatsapp: "7875550202" }))
})

test("guardIdentity covers names, phones, birth date, sex and the center", () => {
  const a = { ...EMPTY, nombres: "Ana", telefono: "1", fechaNacimiento: "1980-01-01", sexo: "femenino" as const }
  const id = guardIdentity(a, "c1")
  // not guarded: email, record; whitespace in a name is not a change
  assert.equal(id, guardIdentity({ ...a, email: "x", record: "2" }, "c1"))
  assert.equal(id, guardIdentity({ ...a, nombres: " Ana " }, "c1"))
  assert.equal(id, guardIdentity({ ...a, apellidos: "  " }, "c1"))
  for (const changed of [
    { ...a, apellidos: "Jr" },
    { ...a, whatsapp: "2" },
    { ...a, telefono: "3" },
    // the warn-name vetoes read birth date and sex: correcting them makes a «possible» step stale
    { ...a, fechaNacimiento: "1981-01-01" },
    { ...a, sexo: "masculino" as const },
  ])
    assert.notEqual(id, guardIdentity(changed, "c1"))
  // another center (multi-center create) is another check
  assert.notEqual(id, guardIdentity(a, "c2"))
  assert.notEqual(id, guardIdentity(a, undefined))
})

test("guardBlock: refused and possible block, needs-link blocks until every relation is chosen", () => {
  assert.equal(guardBlock(null, []), null)
  assert.equal(
    guardBlock({ code: "refused", matches: [match("a", "refuse")], total: 1 }, []),
    "refused"
  )
  const needs = {
    code: "needs-link" as const,
    matches: [match("a", "needs-family-link"), match("b", "warn-phone")],
    total: 2,
  }
  assert.equal(guardBlock(needs, []), "needsLink")
  assert.equal(
    guardBlock(needs, [{ relatedPatientId: "a", relationTypeId: "r" }]),
    null
  )
  // a possible duplicate holds the footer Save: only «Es otra persona, guardar» can move it on
  assert.equal(
    guardBlock({ code: "possible", matches: [match("a", "warn-name")], total: 1 }, []),
    "possible"
  )
})

test("acknowledgeAll acknowledges every shown match", () => {
  assert.deepEqual(acknowledgeAll([match("a", "warn-name"), match("b", "warn-phone")]), {
    acknowledged: ["a", "b"],
    links: [],
  })
})

test("activeRelations keeps active types in sortOrder", () => {
  const rt = (id: string, sortOrder: number, active = true): RelationType => ({
    id,
    slug: id,
    labelKey: `patients.relation.${id}`,
    inverseSlug: id,
    active,
    sortOrder,
  })
  assert.deepEqual(
    activeRelations([rt("c", 3), rt("a", 1), rt("x", 0, false), rt("b", 2)]).map((r) => r.id),
    ["a", "b", "c"]
  )
})

test("phoneTail shows only the last four digits", () => {
  assert.equal(phoneTail("1234"), "…1234")
  assert.equal(phoneTail(null), null)
  assert.equal(phoneTail(""), null)
})

const ID1 = "id-1"
const ID2 = "id-2"
const possible = (ids: string[]) => ({
  code: "possible" as const,
  matches: ids.map((id) => match(id, "warn-phone")),
  total: ids.length,
})

test("guardReducer: a 409 is shown for the identity it answered; a new 409 replaces it", () => {
  let s = guardReducer(GUARD_EMPTY, { type: "conflict", conflict: possible(["a"]), identity: ID1 })
  assert.deepEqual(guardView(s, ID1).conflict?.matches.map((m) => m.id), ["a"])
  // another name/phone → the panel is stale
  assert.equal(guardView(s, ID2).conflict, null)
  s = guardReducer(s, { type: "conflict", conflict: possible(["b"]), identity: ID1 })
  assert.deepEqual(guardView(s, ID1).conflict?.matches.map((m) => m.id), ["b"])
})

test("guardReducer: acknowledgements accumulate and survive a name/phone change", () => {
  let s = guardReducer(GUARD_EMPTY, { type: "conflict", conflict: possible(["a"]), identity: ID1 })
  s = guardReducer(s, { type: "acknowledgeShown", identity: ID1 })
  s = guardReducer(s, { type: "conflict", conflict: possible(["b"]), identity: ID1 })
  s = guardReducer(s, { type: "acknowledgeShown", identity: ID1 })
  assert.deepEqual(guardView(s, ID1).answers.acknowledged, ["a", "b"])
  assert.deepEqual(guardView(s, ID2).answers.acknowledged, ["a", "b"])
  // nothing shown for this identity → nothing new is acknowledged
  s = guardReducer(s, { type: "acknowledgeShown", identity: ID2 })
  assert.deepEqual(guardView(s, ID2).answers.acknowledged, ["a", "b"])
})

test("guardReducer: links belong to the identity they were chosen for", () => {
  let s = guardReducer(GUARD_EMPTY, { type: "link", relatedPatientId: "a", relationTypeId: "r1", identity: ID1 })
  s = guardReducer(s, { type: "link", relatedPatientId: "b", relationTypeId: "r2", identity: ID1 })
  s = guardReducer(s, { type: "link", relatedPatientId: "a", relationTypeId: "r3", identity: ID1 })
  assert.deepEqual(guardView(s, ID1).answers.links, [
    { relatedPatientId: "a", relationTypeId: "r3" },
    { relatedPatientId: "b", relationTypeId: "r2" },
  ])
  // name/phones changed → those links are not sent
  assert.deepEqual(guardView(s, ID2).answers.links, [])
  // a link chosen for the new identity starts a fresh list
  s = guardReducer(s, { type: "link", relatedPatientId: "c", relationTypeId: "r1", identity: ID2 })
  assert.deepEqual(guardView(s, ID2).answers.links, [{ relatedPatientId: "c", relationTypeId: "r1" }])
  assert.deepEqual(guardView(s, ID1).answers.links, [])
})

test("guardReducer: unlink clears a chosen relation", () => {
  let s = guardReducer(GUARD_EMPTY, { type: "link", relatedPatientId: "a", relationTypeId: "r1", identity: ID1 })
  s = guardReducer(s, { type: "link", relatedPatientId: "b", relationTypeId: "r1", identity: ID1 })
  s = guardReducer(s, { type: "unlink", relatedPatientId: "a", identity: ID1 })
  assert.deepEqual(guardView(s, ID1).answers.links, [{ relatedPatientId: "b", relationTypeId: "r1" }])
  // unlinking something never linked is a no-op
  assert.deepEqual(guardReducer(s, { type: "unlink", relatedPatientId: "zz", identity: ID1 }), s)
})

test("guardReducer: reset empties everything and inputs are not mutated", () => {
  const before = guardReducer(GUARD_EMPTY, { type: "conflict", conflict: possible(["a"]), identity: ID1 })
  const snapshot = JSON.stringify(before)
  const after = guardReducer(before, { type: "acknowledgeShown", identity: ID1 })
  assert.equal(JSON.stringify(before), snapshot)
  assert.deepEqual(guardReducer(after, { type: "reset" }), GUARD_EMPTY)
  assert.deepEqual(guardView(GUARD_EMPTY, ID1), {
    conflict: null,
    answers: { acknowledged: [], links: [] },
  })
})

test("guardReducer: switching the center of a create hides the step and drops the links", () => {
  const form = { ...EMPTY, nombres: "Ana", telefono: "7875550101" }
  const inC1 = guardIdentity(form, "c1")
  const inC2 = guardIdentity(form, "c2")
  let s = guardReducer(GUARD_EMPTY, {
    type: "conflict",
    conflict: { code: "needs-link", matches: [match("a", "needs-family-link")], total: 1 },
    identity: inC1,
  })
  s = guardReducer(s, { type: "link", relatedPatientId: "a", relationTypeId: "r1", identity: inC1 })
  assert.equal(guardView(s, inC1).answers.links.length, 1)
  assert.deepEqual(guardView(s, inC2), { conflict: null, answers: { acknowledged: [], links: [] } })
})

// Fake translator: renders the key and its values so the test reads what the screen would get.
const tr = (key: string, values?: Record<string, string>) =>
  values ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(",")})` : key

test("isMaskedMatch: only a match with no name at all from another center", () => {
  assert.equal(isMaskedMatch(match("a", "refuse")), false)
  assert.equal(isMaskedMatch(masked("b", "refuse")), true)
  // readable patient of another center: has a name, not masked
  assert.equal(isMaskedMatch({ ...match("c", "refuse"), otherCenter: true, centerName: "CMR Otherton" }), false)
})

test("matchTitle: the stored name for a readable match", () => {
  assert.equal(matchTitle(match("a", "refuse"), tr), "ANA TEST")
  assert.equal(matchTitle({ ...match("a", "refuse"), lastName: null }, tr), "ANA")
})

test("matchTitle: a masked match is «Paciente de {center} · …last4», never a name", () => {
  assert.equal(matchTitle(masked("a", "refuse"), tr), "maskedPatient(center=CMR Otherton) · …0101")
})

test("matchTitle: the phone part is omitted when phoneLast4 is null", () => {
  assert.equal(matchTitle(masked("a", "warn-name", { phoneLast4: null }), tr), "maskedPatient(center=CMR Otherton)")
})

test("matchTitle: a masked match with no center name falls back to «otro centro»", () => {
  assert.equal(
    matchTitle(masked("a", "refuse", { centerName: null, phoneLast4: null }), tr),
    "maskedPatient(center=anotherCenter)"
  )
})

test("matchCenter: the center name only for a match of another center", () => {
  assert.equal(matchCenter(match("a", "refuse"), tr), null)
  assert.equal(matchCenter({ ...match("a", "refuse"), otherCenter: true, centerName: "CMR Otherton" }, tr), "CMR Otherton")
  assert.equal(matchCenter(masked("a", "refuse", { centerName: null }), tr), "anotherCenter")
})

test("matchActions: same-center refused match can be opened and used", () => {
  assert.deepEqual(matchActions(match("a", "refuse"), "refused"), { open: true, use: true, otherCenterHelp: false })
  // «Usar este paciente» only in the refused step
  assert.deepEqual(matchActions(match("a", "warn-phone"), "possible"), { open: true, use: false, otherCenterHelp: false })
  assert.deepEqual(matchActions(match("a", "warn-name"), null), { open: true, use: false, otherCenterHelp: false })
})

test("matchActions: a readable match of another center opens but is never used here", () => {
  const m = { ...match("a", "refuse"), otherCenter: true, centerName: "CMR Otherton" }
  assert.deepEqual(matchActions(m, "refused"), { open: true, use: false, otherCenterHelp: true })
})

test("matchActions: a masked match offers neither open nor use, only the other-center help", () => {
  for (const code of ["refused", "needs-link", "possible", null] as const)
    assert.deepEqual(matchActions(masked("a", "refuse"), code), { open: false, use: false, otherCenterHelp: true })
})

test("masked matches still flow through acknowledge and the family-link step", () => {
  const ms = [masked("m1", "needs-family-link"), masked("m2", "warn-phone")]
  assert.deepEqual(missingRelations(ms, []).map((m) => m.id), ["m1"])
  assert.equal(guardBlock({ code: "needs-link", matches: ms, total: 2 }, []), "needsLink")
  assert.equal(
    guardBlock({ code: "needs-link", matches: ms, total: 2 }, [{ relatedPatientId: "m1", relationTypeId: "r" }]),
    null
  )
  assert.deepEqual(acknowledgeAll(ms).acknowledged, ["m1", "m2"])
})
