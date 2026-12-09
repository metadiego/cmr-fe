import { test } from "node:test";
import assert from "node:assert/strict";

import { courtesyReasonRequired, givenAtFullDiscount } from "./courtesy-reason-required.ts";

test("givenAtFullDiscount: a priced line at total 0 is given away", () => {
  assert.equal(givenAtFullDiscount({ unitPrice: 50, quantity: 1, total: 0 }), true);
});

test("givenAtFullDiscount: a partial discount is not given away", () => {
  assert.equal(givenAtFullDiscount({ unitPrice: 50, quantity: 1, total: 25 }), false);
});

test("givenAtFullDiscount: a line with no price (exonerated consult) is not given away", () => {
  assert.equal(givenAtFullDiscount({ unitPrice: 0, quantity: 1, total: 0 }), false);
});

test("givenAtFullDiscount: zero quantity never counts", () => {
  assert.equal(givenAtFullDiscount({ unitPrice: 50, quantity: 0, total: 0 }), false);
});

test("courtesyReasonRequired: no line at 100% → false even without a reason", () => {
  assert.equal(courtesyReasonRequired([{ unitPrice: 50, quantity: 1, total: 25 }], null), false);
});

test("courtesyReasonRequired: a line at 100% with no reason → true", () => {
  assert.equal(courtesyReasonRequired([{ unitPrice: 50, quantity: 1, total: 0 }], null), true);
});

test("courtesyReasonRequired: a line at 100% but a reason is already set → false", () => {
  assert.equal(courtesyReasonRequired([{ unitPrice: 50, quantity: 1, total: 0 }], "reason-id"), false);
});
