import { test } from "node:test"
import assert from "node:assert/strict"

import { guardIdentity } from "./duplicate-guard.ts"
import { EMPTY } from "./guard-test-form.ts"

test("guardIdentity covers names, phones, birth date, sex and the center", () => {
  const a = { ...EMPTY, nombres: "Ana", telefono: "7875550101", fechaNacimiento: "1980-01-01", sexo: "femenino" as const }
  const id = guardIdentity(a, "c1")
  // not guarded: email, record; whitespace in a name is not a change
  assert.equal(id, guardIdentity({ ...a, email: "x", record: "2" }, "c1"))
  assert.equal(id, guardIdentity({ ...a, nombres: " Ana " }, "c1"))
  assert.equal(id, guardIdentity({ ...a, apellidos: "  " }, "c1"))
  for (const changed of [
    { ...a, apellidos: "Jr" },
    { ...a, whatsapp: "7875550202" },
    { ...a, telefono: "7875550303" },
    // the rules' vetoes read birth date and sex: correcting them makes a shown step stale
    { ...a, fechaNacimiento: "1981-01-01" },
    { ...a, sexo: "masculino" as const },
  ])
    assert.notEqual(id, guardIdentity(changed, "c1"))
  // another center (multi-center create) is another check
  assert.notEqual(id, guardIdentity(a, "c2"))
  assert.notEqual(id, guardIdentity(a, undefined))
})

test("guardIdentity reads phones as the BE does: their usable digits, not how they are typed", () => {
  const a = { ...EMPTY, nombres: "Ana", telefono: "7875550101", whatsapp: "7875550202" }
  const id = guardIdentity(a, "c1")
  // the same numbers typed another way are the same step: a chosen relation survives
  for (const same of [
    { ...a, telefono: "(787) 555-0101" },
    { ...a, telefono: " 787 555 0101 " },
    { ...a, telefono: "1-787-555-0101" },
    // which field holds which number does not matter: the BE compares one set of numbers
    { ...a, telefono: "7875550202", whatsapp: "7875550101" },
    // a fragment too short to compare (or filler) is not a phone to the guard
    { ...a, whatsapp: "7875550202", email: "x" },
  ])
    assert.equal(id, guardIdentity(same, "c1"))
  assert.equal(
    guardIdentity({ ...a, whatsapp: "" }, "c1"),
    guardIdentity({ ...a, whatsapp: "555" }, "c1")
  )
  assert.equal(
    guardIdentity({ ...a, whatsapp: "" }, "c1"),
    guardIdentity({ ...a, whatsapp: "0000000000" }, "c1")
  )
  // another number is another step
  assert.notEqual(id, guardIdentity({ ...a, whatsapp: "7875550203" }, "c1"))
})
