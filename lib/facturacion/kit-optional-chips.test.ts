import { test } from "node:test";
import assert from "node:assert/strict";

import { kitOptionalChips } from "./kit-optional-chips.ts";

test("included optionals come first, the ones left out after, with their price", () => {
  const chips = kitOptionalChips([
    { componentId: "inf", name: "Infiltración", incrementalPrice: 3000, incluido: false },
    { componentId: "prp", name: "PRP", incrementalPrice: 500, incluido: true },
  ]);
  assert.deepEqual(chips, [
    { id: "prp", name: "PRP", price: 500, included: true },
    { id: "inf", name: "Infiltración", price: 3000, included: false },
  ]);
});

test("a kit with no optionals has no chips; a missing price reads as 0", () => {
  assert.deepEqual(kitOptionalChips([]), []);
  assert.equal(kitOptionalChips([{ componentId: "x", name: "X", incrementalPrice: null, incluido: false }])[0].price, 0);
});
