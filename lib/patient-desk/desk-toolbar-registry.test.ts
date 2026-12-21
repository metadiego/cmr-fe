import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import {
  DESK_TOOLBAR_KEYS,
  DESK_CORE_CONTROLS,
  TOOLBAR_COMPONENT_BY_KEY,
  CORE_CONTROL_COMPONENT_BY_KEY,
  EXCLUDED_COMPONENTS,
  extractJsxComponents,
} from "./desk-toolbar-registry.ts"

// Guards against a new patient-desk toolbar/header element being born without a visibility switch
// (cmr-be #943, handoff-desk-toolbar-visibility.md): every component rendered in the desk's two
// toolbar-carrying files must be classified as a toolbar item, a core control, or an explicitly
// reasoned exclusion — nothing may join unclassified.
const patientDeskSource = readFileSync("components/patient-desk/patient-desk.tsx", "utf8")
const toolbarRowSource = readFileSync("components/patient-desk/patient-desk-toolbar-row.tsx", "utf8")

const rendered = new Set([
  ...extractJsxComponents(patientDeskSource),
  ...extractJsxComponents(toolbarRowSource),
])

test("extractJsxComponents finds JSX tags and ignores TS generics", () => {
  const src = `
    function X() {
      const [a] = React.useState<PatientKind | null>(null)
      return (
        <PageContainer>
          <Foo bar="baz" />
          <Bar.Baz />
        </PageContainer>
      )
    }
  `
  const found = extractJsxComponents(src)
  assert.ok(found.includes("PageContainer"))
  assert.ok(found.includes("Foo"))
  assert.ok(!found.includes("PatientKind"), "a generic type parameter must not count as JSX")
})

test("every component rendered by the desk is classified: toolbar item, core control, or excluded", () => {
  const unclassified = [...rendered].filter(
    (name) =>
      !(name in TOOLBAR_COMPONENT_BY_KEY) &&
      !(name in CORE_CONTROL_COMPONENT_BY_KEY) &&
      !(EXCLUDED_COMPONENTS as readonly string[]).includes(name),
  )
  assert.deepEqual(
    unclassified,
    [],
    "new patient-desk element(s) with no visibility decision — add to TOOLBAR_COMPONENT_BY_KEY " +
      "(configurable), CORE_CONTROL_COMPONENT_BY_KEY (never configurable), or EXCLUDED_COMPONENTS " +
      "(not a toolbar element, with why)",
  )
})

test("every toolbar component the registry maps is actually rendered somewhere on the desk", () => {
  const missing = Object.keys(TOOLBAR_COMPONENT_BY_KEY).filter((name) => !rendered.has(name));
  assert.deepEqual(missing, [], "registry entry for a component the desk no longer renders — stale mapping");
})

test("DESK_TOOLBAR_KEYS has exactly the 11 keys the BE registry declares, no duplicates", () => {
  assert.equal(DESK_TOOLBAR_KEYS.length, 11)
  assert.equal(new Set(DESK_TOOLBAR_KEYS).size, 11)
})

test("every toolbar key maps to exactly one rendered component", () => {
  const keysCovered = new Set(Object.values(TOOLBAR_COMPONENT_BY_KEY))
  assert.deepEqual([...DESK_TOOLBAR_KEYS].sort(), [...keysCovered].sort())
})

test("DESK_CORE_CONTROLS has the 4 non-configurable controls, no duplicates", () => {
  assert.equal(DESK_CORE_CONTROLS.length, 4)
  assert.equal(new Set(DESK_CORE_CONTROLS).size, 4)
})
