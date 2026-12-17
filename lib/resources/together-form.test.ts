import { test } from "node:test";
import assert from "node:assert/strict";

import { togetherBody, togetherInvalid, togetherRows } from "./together-form.ts";

test("every therapy of the center gets a row; one without a rule shows an empty list and no max", () => {
  const rows = togetherRows(["laser", "npt", "vitc"], [{ serviceSlug: "npt", with: ["vitc"], maxAtOnce: 2 }]);
  assert.deepEqual(rows, [
    { serviceSlug: "laser", with: [], maxAtOnce: null },
    { serviceSlug: "npt", with: ["vitc"], maxAtOnce: 2 },
    { serviceSlug: "vitc", with: [], maxAtOnce: null },
  ]);
});

test("a rule whose slug is no therapy of this center still shows (it can be cleared), after the center's", () => {
  const rows = togetherRows(["npt"], [{ serviceSlug: "old_slug", with: [], maxAtOnce: 3 }]);
  assert.deepEqual(rows.map((r) => r.serviceSlug), ["npt", "old_slug"]);
});

test("a slug listed twice by the center is one row", () => {
  assert.equal(togetherRows(["npt", "npt"], []).length, 1);
});

test("invalid: with itself, a list without a max, a max under 2 or not whole", () => {
  assert.equal(togetherInvalid("npt", ["npt"], "2"), "selfPair");
  assert.equal(togetherInvalid("npt", ["vitc"], ""), "maxRequired");
  assert.equal(togetherInvalid("npt", ["vitc"], "1"), "maxTooSmall");
  assert.equal(togetherInvalid("npt", ["vitc"], "2.5"), "maxTooSmall");
  assert.equal(togetherInvalid("npt", ["vitc"], "2"), null);
  assert.equal(togetherInvalid("npt", [], ""), null);
});

test("the body: sorted unique list, empty max = null (with an empty list that removes the rule)", () => {
  assert.deepEqual(togetherBody(["vitc", "laser", "vitc"], " 3 "), { with: ["laser", "vitc"], maxAtOnce: 3 });
  assert.deepEqual(togetherBody([], ""), { with: [], maxAtOnce: null });
});
