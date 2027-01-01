import { test } from "node:test"
import assert from "node:assert/strict"

import { toStaffOptions, voiceAssistantId } from "./day-list.ts"

// Split out of day-list.test.ts to stay under the 600-line ceiling (eslint.config.mjs), like
// day-list-search.test.ts. Moved unchanged; the test count is the same.
// ---- staff picker options (owner request 28-nov: the Operadora filter lists operators only) ----
test("staff options: one per person across clinics, named, sorted, nameless dropped", () => {
  const bay = [
    { id: "b", name: "Vanessa", lastName: "Cladio" },
    { id: "a", name: "Karola", lastName: "Blasini" },
    { id: "x", name: "", lastName: null },
  ]
  const cag = [{ id: "a", name: "Karola", lastName: "Blasini" }]
  assert.deepEqual(toStaffOptions([bay, cag]), [
    { id: "a", name: "Karola Blasini" },
    { id: "b", name: "Vanessa Cladio" },
  ])
  assert.deepEqual(toStaffOptions([]), [])
})

test("voiceAssistantId: the one person flagged voiceAssistant, null when none or the field is absent", () => {
  const lists = [[{ id: "a", voiceAssistant: false }, { id: "b", voiceAssistant: true }], [{ id: "c" }]]
  assert.equal(voiceAssistantId(lists), "b")
  assert.equal(voiceAssistantId([[{ id: "a" }]]), null)
  assert.equal(voiceAssistantId([]), null)
})
