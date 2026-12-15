import { test } from "node:test";
import assert from "node:assert/strict";

import { countsAsSale } from "./counts-as-sale.ts";

test("emitida counts as a sale", () => {
  assert.equal(countsAsSale("emitida"), true);
});

test("devuelta_parcial and devuelta_total count as a sale (they were issued)", () => {
  assert.equal(countsAsSale("devuelta_parcial"), true);
  assert.equal(countsAsSale("devuelta_total"), true);
});

test("borrador does not count as a sale", () => {
  assert.equal(countsAsSale("borrador"), false);
});

test("anulada does not count as a sale", () => {
  assert.equal(countsAsSale("anulada"), false);
});

test("missing/empty estado counts as a sale (the rule excludes only borrador/anulada, never a BE value in practice)", () => {
  assert.equal(countsAsSale(null), true);
  assert.equal(countsAsSale(undefined), true);
  assert.equal(countsAsSale(""), true);
});
