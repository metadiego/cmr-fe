import { test } from "node:test"
import assert from "node:assert/strict"

import {
  activeRelations,
  elsewhereLine,
  splitByCenter,
  saveBlock,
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
  matchAdvice,
  matchNeed,
  matchChoices,
  matchResolved,
  moreCount,
  phoneTail,
  reasonValid,
  shownMatches,
} from "./duplicate-guard.ts"
import type { RelationType } from "../api/patient-family.ts"
import { ApiError } from "../api/types.ts"
import type { DuplicateMatch } from "../api/patient-duplicates.ts"
import type { FormState } from "../../components/clientes/paciente-form-model.ts"
import { EMPTY, phones } from "./guard-test-form.ts"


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
    const m = [match("a", "same-person")]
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
  const m = [match("a", "same-person"), match("b", "same-person")]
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
      phones: phones(" ", ""),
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
        phones: phones("787 555 0101", " "),
      },
      "p1"
    ),
    {
      patientId: "p1",
      firstName: "Ana",
      lastName: "Test",
      dateOfBirth: "1980-05-01",
      sex: "femenino",
      // the same list a save sends: blank rows left out
      phones: [{ number: "787 555 0101", label: null, whatsapp: false, primary: true }],
    }
  )
})

test("duplicateCheckInput: a phone alone, or one name alone, is enough", () => {
  assert.deepEqual(duplicateCheckInput({ ...EMPTY, phones: phones("7875550102") }), {
    phones: [{ number: "7875550102", label: null, whatsapp: false, primary: true }],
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
    duplicateCheckKey({ ...a, dateOfBirth: "2000-01-01" }, "c1")
  )
  assert.notEqual(duplicateCheckKey(a, undefined), duplicateCheckKey(a, "c1"))
})

test("moreCount never goes negative", () => {
  assert.equal(moreCount(14, 10), 4)
  assert.equal(moreCount(3, 10), 0)
  assert.equal(moreCount(10, 10), 0)
})

test("matchNeed: same patient refused, similar name needs a link, same phone a link or a reason", () => {
  assert.equal(matchNeed(match("a", "same-person")), "refused")
  assert.equal(matchNeed(match("a", "same-name-and-birth-date")), "refused")
  assert.equal(matchNeed(match("a", "needs-family-link")), "link")
  assert.equal(matchNeed(match("a", "warn-phone")), "linkOrReason")
})

test("reasonValid: 5 to 500 characters after trimming", () => {
  assert.equal(reasonValid(undefined), false)
  assert.equal(reasonValid("  abcd  "), false)
  assert.equal(reasonValid(" abcde "), true)
  assert.equal(reasonValid("x".repeat(500)), true)
  assert.equal(reasonValid("x".repeat(501)), false)
})

test("matchChoices: same-phone offers same/family/other; similar name same/family; refused none", () => {
  assert.deepEqual(matchChoices(match("a", "warn-phone")), ["same", "family", "other"])
  assert.deepEqual(matchChoices(match("a", "needs-family-link")), ["same", "family"])
  assert.deepEqual(matchChoices(match("a", "same-person")), [])
  assert.deepEqual(matchChoices(match("a", "same-name-and-birth-date")), [])
})

const ans = (o: Partial<{ links: { relatedPatientId: string; relationTypeId: string }[]; reasons: Record<string, string>; choices: Record<string, "same" | "family" | "other"> }> = {}) => ({
  links: [],
  reasons: {},
  choices: {},
  ...o,
})
const linkTo = (id: string) => [{ relatedPatientId: id, relationTypeId: "r" }]

test("matchResolved: step 1 first; then family needs a relation, other a valid reason; same or refused never", () => {
  // nothing clears a refused match
  assert.equal(matchResolved(match("a", "same-person"), ans({ links: linkTo("a"), choices: { a: "family" } })), false)
  // no choice yet: not resolved, even with a link or a reason typed
  assert.equal(matchResolved(match("a", "warn-phone"), ans({ reasons: { a: "su esposo" } })), false)
  assert.equal(matchResolved(match("a", "needs-family-link"), ans({ links: linkTo("a") })), false)
  // «es el mismo paciente»: stays blocked
  assert.equal(matchResolved(match("a", "warn-phone"), ans({ choices: { a: "same" } })), false)
  // «es familiar»: needs the relation
  assert.equal(matchResolved(match("a", "needs-family-link"), ans({ choices: { a: "family" } })), false)
  assert.equal(matchResolved(match("a", "needs-family-link"), ans({ choices: { a: "family" }, links: linkTo("a") })), true)
  assert.equal(matchResolved(match("a", "warn-phone"), ans({ choices: { a: "family" }, links: linkTo("a") })), true)
  // the reason does not count when the choice is family
  assert.equal(matchResolved(match("a", "warn-phone"), ans({ choices: { a: "family" }, reasons: { a: "su esposo" } })), false)
  // «es otra persona»: needs a valid reason; not offered for a similar name
  assert.equal(matchResolved(match("a", "warn-phone"), ans({ choices: { a: "other" }, reasons: { a: "no" } })), false)
  assert.equal(matchResolved(match("a", "warn-phone"), ans({ choices: { a: "other" }, reasons: { a: "su esposo" } })), true)
  assert.equal(matchResolved(match("a", "needs-family-link"), ans({ choices: { a: "other" }, reasons: { a: "su esposo" } })), false)
})

test("guardPayload: links only where the choice is family, reasons only where it is other (trimmed, valid, on screen); never acknowledgements", () => {
  assert.deepEqual(guardPayload(ans(), []), {})
  const ms = [match("a", "warn-phone"), match("b", "warn-phone"), match("c", "needs-family-link"), match("d", "warn-phone"), match("e", "warn-phone")]
  const out = guardPayload(
    ans({
      links: [...linkTo("b"), ...linkTo("c"), ...linkTo("e")],
      reasons: { a: "  su esposo  ", b: "linked instead", d: "no", e: "changed mind", z: "not on screen" },
      choices: { a: "other", b: "family", c: "family", d: "other", e: "other" },
    }),
    ms
  )
  assert.deepEqual(out, {
    familyLinks: [...linkTo("b"), ...linkTo("c")],
    // e switched from «familiar» to «otra persona»: its reason goes, its old link does not
    duplicateReasons: [
      { relatedPatientId: "a", reason: "su esposo" },
      { relatedPatientId: "e", reason: "changed mind" },
    ],
  })
  assert.equal("acknowledgedPatientIds" in out, false)
})

test("shownMatches: the 409 for this input wins over the live check; an empty live list is nothing", () => {
  const live = { matches: [match("a", "warn-phone")], total: 1 }
  assert.equal(shownMatches(null, null), null)
  assert.equal(shownMatches(null, { matches: [], total: 0 }), null)
  assert.deepEqual(shownMatches(null, live), live)
  assert.deepEqual(
    shownMatches({ code: "refused", matches: [match("b", "same-person")], total: 3 }, live),
    { matches: [match("b", "same-person")], total: 3 }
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
  // an edit always sends its phone list (here none), as its save does
  assert.deepEqual(duplicateCheckInput(form, "p1", undefined), {
    patientId: "p1",
    firstName: "Ana",
    phones: [],
  })
  // a center alone is still nothing to check
  assert.equal(duplicateCheckInput(EMPTY, undefined, ["c1"]), null)
})

test("duplicateCheckKey ignores undefined entries", () => {
  const a = { firstName: "Ana" }
  assert.equal(
    duplicateCheckKey(a, "c1"),
    duplicateCheckKey({ ...a, patientId: undefined, dateOfBirth: undefined }, "c1")
  )
})

test("liveCheckRequest: no tenant, no check", () => {
  const form = { ...EMPTY, nombres: "Ana", phones: phones("7875550101") }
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
    phones: phones("7875550101"),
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
  // the same phone written another way, or in another row, is the same phone set
  assert.equal(edit({ ...initial, phones: phones("(787) 555-0101") }), null)
  assert.equal(edit({ ...initial, phones: phones("", "+1 787 555 0101") }), null)
  // a filler number is no phone: adding one changes nothing
  assert.equal(edit({ ...initial, phones: phones("7875550101", "0000000000") }), null)
  const changed = edit({ ...initial, phones: phones("7875550199") })
  assert.deepEqual(changed?.input, {
    patientId: "p1",
    firstName: "Ana",
    lastName: "Test",
    dateOfBirth: "1980-01-01",
    sex: "femenino",
    phones: [{ number: "7875550199", label: null, whatsapp: false, primary: true }],
  })
  assert.ok(edit({ ...initial, apellidos: "Test Jr" }))
  assert.ok(edit({ ...initial, phones: phones("7875550101", "7875550202") }))
  // an edit that empties the list sends phones: [] (the same as its save), not "check the stored ones"
  assert.deepEqual(edit({ ...initial, phones: phones() })?.input.phones, [])
})

test("guardBlock: strictest open step first; null once every match is cleared", () => {
  assert.equal(guardBlock([], ans()), null)
  const ms = [match("a", "needs-family-link"), match("b", "warn-phone")]
  assert.equal(guardBlock([match("x", "same-person"), ...ms], ans()), "refused")
  // «es el mismo paciente» blocks like a refusal
  assert.equal(guardBlock(ms, ans({ choices: { a: "same" } })), "refused")
  assert.equal(guardBlock(ms, ans()), "needsChoice")
  assert.equal(guardBlock(ms, ans({ choices: { a: "family", b: "other" } })), "needsLink")
  assert.equal(guardBlock(ms, ans({ choices: { a: "family", b: "other" }, links: linkTo("a") })), "needsReason")
  assert.equal(
    guardBlock(ms, ans({ choices: { a: "family", b: "other" }, links: linkTo("a"), reasons: { b: "comparten celular" } })),
    null
  )
})

test("matchAdvice: a problem and a way out for every rule; same person asks for the birth date until one is typed", () => {
  const noDate = { fechaNacimiento: "" }
  const dated = { fechaNacimiento: "1992-12-03" }
  assert.deepEqual(matchAdvice(match("a", "same-person"), noDate), {
    problem: "samePersonProblem",
    solution: "samePersonSolutionAddDate",
  })
  assert.equal(matchAdvice(match("a", "same-person"), dated).solution, "samePersonSolutionDated")
  assert.deepEqual(matchAdvice(match("a", "same-name-and-birth-date"), dated), {
    problem: "sameNameDateProblem",
    solution: "sameNameDateSolution",
  })
  // the cards that can be cleared ask the step-by-step question instead of a second text
  assert.deepEqual(matchAdvice(match("a", "needs-family-link"), noDate), { problem: "familyProblem", solution: null })
  assert.deepEqual(matchAdvice(match("a", "warn-phone"), noDate), { problem: "phoneProblem", solution: null })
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

test("guardReducer: reasons are kept by patient id and survive a name/phone/birth-date change", () => {
  let s = guardReducer(GUARD_EMPTY, { type: "reason", relatedPatientId: "a", reason: "su esposo" })
  s = guardReducer(s, { type: "reason", relatedPatientId: "b", reason: "su hija" })
  s = guardReducer(s, { type: "reason", relatedPatientId: "a", reason: "su esposo, comparten celular" })
  assert.deepEqual(guardView(s, ID1).answers.reasons, { a: "su esposo, comparten celular", b: "su hija" })
  assert.deepEqual(guardView(s, ID2).answers.reasons, guardView(s, ID1).answers.reasons)
})

test("guardReducer: the step-1 choice is kept by patient id; choosing again replaces it", () => {
  let s = guardReducer(GUARD_EMPTY, { type: "choose", relatedPatientId: "a", choice: "family" })
  s = guardReducer(s, { type: "choose", relatedPatientId: "b", choice: "other" })
  s = guardReducer(s, { type: "choose", relatedPatientId: "a", choice: "same" })
  assert.deepEqual(guardView(s, ID1).answers.choices, { a: "same", b: "other" })
  assert.deepEqual(guardView(s, ID2).answers.choices, { a: "same", b: "other" })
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
  const after = guardReducer(before, { type: "reason", relatedPatientId: "a", reason: "su esposo" })
  assert.equal(JSON.stringify(before), snapshot)
  assert.deepEqual(guardReducer(after, { type: "reset" }), GUARD_EMPTY)
  assert.deepEqual(guardView(GUARD_EMPTY, ID1), {
    conflict: null,
    answers: { links: [], reasons: {}, choices: {} },
  })
})

test("guardReducer: switching the center of a create hides the step and drops the links", () => {
  const form = { ...EMPTY, nombres: "Ana", phones: phones("7875550101") }
  const inC1 = guardIdentity(form, "c1")
  const inC2 = guardIdentity(form, "c2")
  let s = guardReducer(GUARD_EMPTY, {
    type: "conflict",
    conflict: { code: "needs-link", matches: [match("a", "needs-family-link")], total: 1 },
    identity: inC1,
  })
  s = guardReducer(s, { type: "link", relatedPatientId: "a", relationTypeId: "r1", identity: inC1 })
  assert.equal(guardView(s, inC1).answers.links.length, 1)
  assert.deepEqual(guardView(s, inC2), { conflict: null, answers: { links: [], reasons: {}, choices: {} } })
})

// Fake translator: renders the key and its values so the test reads what the screen would get.
const tr = (key: string, values?: Record<string, string>) =>
  values ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(",")})` : key

test("isMaskedMatch: only a match with no name at all from another center", () => {
  assert.equal(isMaskedMatch(match("a", "same-person")), false)
  assert.equal(isMaskedMatch(masked("b", "same-person")), true)
  // readable patient of another center: has a name, not masked
  assert.equal(isMaskedMatch({ ...match("c", "same-person"), otherCenter: true, centerName: "CMR Otherton" }), false)
})

test("matchTitle: the stored name for a readable match", () => {
  assert.equal(matchTitle(match("a", "same-person"), tr), "ANA TEST")
  assert.equal(matchTitle({ ...match("a", "same-person"), lastName: null }, tr), "ANA")
})

test("matchTitle: a masked match is «Paciente de {center} · …last4», never a name", () => {
  assert.equal(matchTitle(masked("a", "same-person"), tr), "maskedPatient(center=CMR Otherton) · …0101")
})

test("matchTitle: the phone part is omitted when phoneLast4 is null", () => {
  assert.equal(matchTitle(masked("a", "same-name-and-birth-date", { phoneLast4: null }), tr), "maskedPatient(center=CMR Otherton)")
})

test("matchTitle: a masked match with no center name falls back to «otro centro»", () => {
  assert.equal(
    matchTitle(masked("a", "same-person", { centerName: null, phoneLast4: null }), tr),
    "maskedPatient(center=anotherCenter)"
  )
})

test("matchCenter: the center name only for a match of another center", () => {
  assert.equal(matchCenter(match("a", "same-person"), tr), null)
  assert.equal(matchCenter({ ...match("a", "same-person"), otherCenter: true, centerName: "CMR Otherton" }, tr), "CMR Otherton")
  assert.equal(matchCenter(masked("a", "same-person", { centerName: null }), tr), "anotherCenter")
})

test("matchActions: same-center refused match can be opened and used", () => {
  assert.deepEqual(matchActions(match("a", "same-person")), { open: true, use: true, otherCenterHelp: false })
  assert.deepEqual(matchActions(match("a", "same-name-and-birth-date")), { open: true, use: true, otherCenterHelp: false })
  // «Usar este paciente» only when it is the same patient
  assert.deepEqual(matchActions(match("a", "warn-phone")), { open: true, use: false, otherCenterHelp: false })
  assert.deepEqual(matchActions(match("a", "needs-family-link")), { open: true, use: false, otherCenterHelp: false })
})

test("matchActions: a readable match of another center opens but is never used here", () => {
  const m = { ...match("a", "same-person"), otherCenter: true, centerName: "CMR Otherton" }
  assert.deepEqual(matchActions(m), { open: true, use: false, otherCenterHelp: true })
})

test("matchActions: a masked match offers neither open nor use, only the other-center help", () => {
  for (const rule of ["same-person", "same-name-and-birth-date", "needs-family-link", "warn-phone"] as const)
    assert.deepEqual(matchActions(masked("a", rule)), { open: false, use: false, otherCenterHelp: true })
})

test("masked matches still flow through the family-link and reason steps", () => {
  const ms = [masked("m1", "needs-family-link"), masked("m2", "warn-phone")]
  assert.equal(guardBlock(ms, ans()), "needsChoice")
  const done = ans({ links: linkTo("m1"), reasons: { m2: "su esposo" }, choices: { m1: "family", m2: "other" } })
  assert.equal(guardBlock(ms, done), null)
  assert.deepEqual(guardPayload(done, ms).duplicateReasons, [{ relatedPatientId: "m2", reason: "su esposo" }])
})

test("splitByCenter: a relative or shared phone in another center stays in the guard", () => {
  const phone = { ...match("p", "warn-phone"), otherCenter: true }
  const link = { ...match("l", "needs-family-link"), otherCenter: true }
  const r = splitByCenter({ matches: [phone, link], total: 2 })
  assert.deepEqual(r.elsewhere, [])
  assert.deepEqual(r.local?.matches.map((m) => m.id), ["p", "l"])
})

test("saveBlock: the same person in another center blocks the save (cmr-be #950)", () => {
  const there = { ...match("b", "same-person"), otherCenter: true }
  assert.equal(saveBlock(null, [there]), "elsewhere")
  assert.equal(saveBlock(null, []), null)
  assert.equal(saveBlock("needsChoice", [there]), "needsChoice")
})

test("splitByCenter: the same person in another center leaves the guard as `elsewhere`", () => {
  const here = match("a", "same-person")
  const there = { ...match("b", "same-person"), otherCenter: true, centerId: "c2", centerName: "CMR Bayamon", phoneLast4: "4387" }
  assert.deepEqual(splitByCenter(null), { local: null, elsewhere: [] })
  const onlyThere = splitByCenter({ matches: [there], total: 1 })
  assert.equal(onlyThere.local, null)
  assert.deepEqual(onlyThere.elsewhere.map((m) => m.id), ["b"])
  const both = splitByCenter({ matches: [here, there], total: 5 })
  assert.deepEqual(both.local, { matches: [here], total: 4 })
  assert.equal(both.elsewhere.length, 1)
})

test("elsewhereLine: center, phone tail and record (empty when masked)", () => {
  const there = { ...match("b", "same-person"), otherCenter: true, centerName: "CMR Bayamon", phoneLast4: "4387", medicalRecordNumber: "16371" }
  assert.deepEqual(elsewhereLine(there, "otro centro"), { center: "CMR Bayamon", phone: "…4387", record: "16371" })
  assert.deepEqual(elsewhereLine({ ...there, centerName: null, phoneLast4: null, medicalRecordNumber: null }, "otro centro"), { center: "otro centro", phone: "—", record: "" })
})
