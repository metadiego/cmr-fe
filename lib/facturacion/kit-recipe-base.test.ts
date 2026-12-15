import { test } from "node:test";
import assert from "node:assert/strict";

import { kitDialogDirty, kitLineBase, kitLineComponentIds, kitLineNotIncluded } from "./kit-recipe-base.ts";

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

// Caguas 001784, PROTOCOLO RODILLA ×2, read from prod on 9-dec-2026 (ids shortened): the recipe, the
// line's sealed optionals and the ids of the line's `content`, which is what the receipt prints.
const RODILLA = [
  { componentId: "ondas", quantity: 3, optional: false, includedByDefault: true },
  { componentId: "mls", quantity: 12, optional: false, includedByDefault: true },
  { componentId: "hilt", quantity: 12, optional: false, includedByDefault: true },
  { componentId: "emtt", quantity: 12, optional: false, includedByDefault: true },
  { componentId: "pemf", quantity: 12, optional: false, includedByDefault: true },
  { componentId: "bpc157", quantity: 12, optional: false, includedByDefault: true },
  { componentId: "infiltracion", quantity: 1, optional: true, includedByDefault: false, incrementalPrice: 3000 },
];
const RECEIPT_001784 = ["ondas", "mls", "hilt", "emtt", "pemf", "bpc157", "infiltracion"];

test("001784: the dialog lists exactly the components the receipt prints", () => {
  const line = { customization: null, optionalItemsIncluded: ["infiltracion"] };
  assert.deepEqual(kitLineComponentIds(line, RODILLA), RECEIPT_001784);
});

test("001784 before the repair (nothing included): the dialog no longer shows the infiltration", () => {
  const line = { customization: null, optionalItemsIncluded: [] };
  assert.deepEqual(kitLineComponentIds(line, RODILLA), RECEIPT_001784.filter((id) => id !== "infiltracion"));
});

test("a saved customization is what the line carries, whatever the recipe says", () => {
  const line = { customization: { componentes: [{ productId: "ondas" }, { productId: "extra" }] }, optionalItemsIncluded: [] };
  assert.deepEqual(kitLineComponentIds(line, RODILLA), ["ondas", "extra"]);
});

test("the dialog is dirty once anything is added, removed or retyped, and clean otherwise", () => {
  const clean = { removed: {}, qty: {}, added: [], mult: {} };
  assert.equal(kitDialogDirty(clean), false);
  assert.equal(kitDialogDirty({ ...clean, added: [{}] }), true);
  assert.equal(kitDialogDirty({ ...clean, removed: { a: true } }), true);
  assert.equal(kitDialogDirty({ ...clean, removed: { a: false } }), false);
  assert.equal(kitDialogDirty({ ...clean, qty: { a: "2" } }), true);
});
