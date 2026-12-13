import { test } from "node:test";
import assert from "node:assert/strict";

import { isSparseCard, isZeroCard } from "./callcenter-rate.ts";

test("isZeroCard: no calls at all in range", () => {
  assert.equal(isZeroCard({ total: 0, answerRate: null }), true);
  assert.equal(isZeroCard({ total: 0, answerRate: 100 }), true);
  assert.equal(isZeroCard({ total: 1, answerRate: null }), false);
});

test("isSparseCard: some calls but too few for a rate", () => {
  assert.equal(isSparseCard({ total: 3, answerRate: null }), true);
  assert.equal(isSparseCard({ total: 0, answerRate: null }), false);
  assert.equal(isSparseCard({ total: 20, answerRate: 82.2 }), false);
});
