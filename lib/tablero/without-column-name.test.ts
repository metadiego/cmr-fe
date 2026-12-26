import { test } from "node:test"
import assert from "node:assert/strict"

import { withoutColumnName } from "./without-column-name.ts"

test("drops the column's name from the start of the value, whatever the case", () => {
  assert.equal(withoutColumnName("CONSULTA SEGUIMIENTO", "Consulta"), "SEGUIMIENTO")
  assert.equal(withoutColumnName("Consulta nueva", "Consulta"), "nueva")
})

test("keeps the whole value when it does not repeat the name, or nothing readable would be left", () => {
  for (const v of ["Seguimiento", "Consulta", "Consultas varias", "Consulta de dolor", "Consulta - PRP", ""])
    assert.equal(withoutColumnName(v, "Consulta"), v)
  assert.equal(withoutColumnName("Consulta nueva", ""), "Consulta nueva")
})
