import { test } from "node:test";
import assert from "node:assert/strict";

import { kitLineBase, kitLineNotIncluded } from "./kit-recipe-base.ts";

const recipe = [
  { componentId: "prp", quantity: 1, optional: false },
  { componentId: "infiltration", quantity: 1, optional: true, includedByDefault: false, incrementalPrice: 3000 },
  { componentId: "estimated", quantity: 1, estimated: true },
  { componentId: "inactive", quantity: 1, active: false },
];
const ids = (rows: { componentId: string }[]) => rows.map((r) => r.componentId);

test("an optional the line does not include is not in the base, and is listed as not included", () => {
  assert.deepEqual(ids(kitLineBase(recipe, [])), ["prp"]);
  assert.deepEqual(ids(kitLineNotIncluded(recipe, [])), ["infiltration"]);
});

test("the same optional, once included in the line, is in the base", () => {
  assert.deepEqual(ids(kitLineBase(recipe, ["infiltration"])), ["prp", "infiltration"]);
  assert.deepEqual(kitLineNotIncluded(recipe, ["infiltration"]), []);
});

test("a line that never sealed a selection falls back to includedByDefault", () => {
  const withDefault = recipe.map((c) => (c.componentId === "infiltration" ? { ...c, includedByDefault: true } : c));
  assert.deepEqual(ids(kitLineBase(withDefault, null)), ["prp", "infiltration"]);
  assert.deepEqual(ids(kitLineBase(recipe, null)), ["prp"]);
});

test("a sealed selection wins over includedByDefault (a default left out stays out)", () => {
  const withDefault = recipe.map((c) => (c.componentId === "infiltration" ? { ...c, includedByDefault: true } : c));
  assert.deepEqual(ids(kitLineBase(withDefault, [])), ["prp"]);
});
