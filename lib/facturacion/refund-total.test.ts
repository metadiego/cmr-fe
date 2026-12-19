import { test } from "node:test";
import assert from "node:assert/strict";

import { parseRefundTotal, refundLineDescription, refundTotalBody } from "./refund-total.ts";

test("parseRefundTotal: positive, two decimals at most, comma as decimal point", () => {
  assert.equal(parseRefundTotal("890"), 890);
  assert.equal(parseRefundTotal(" 881,75 "), 881.75);
  assert.equal(parseRefundTotal("895.5"), 895.5);
  assert.equal(parseRefundTotal("0"), null);
  assert.equal(parseRefundTotal("1.234"), null);
  assert.equal(parseRefundTotal("-5"), null);
  assert.equal(parseRefundTotal(""), null);
  assert.equal(parseRefundTotal("abc"), null);
});

test("refundTotalBody: needs a total and a reason", () => {
  assert.equal(refundTotalBody("890", "  "), null);
  assert.equal(refundTotalBody("", "Acordado"), null);
  assert.equal(refundTotalBody("890", "x".repeat(501)), null);
  assert.deepEqual(refundTotalBody("890", " Acordado con la familia "), { total: 890, changeReason: "Acordado con la familia" });
});

test("refundLineDescription: parent line vs kit component", () => {
  const balances = [
    { invoiceItemId: "a", invoiceItemComponentId: null, description: "Ondas de choque" },
    { invoiceItemId: "a", invoiceItemComponentId: "c1", description: "Gel" },
  ];
  assert.equal(refundLineDescription(balances, { invoiceItemId: "a", invoiceItemComponentId: null }), "Ondas de choque");
  assert.equal(refundLineDescription(balances, { invoiceItemId: "a", invoiceItemComponentId: "c1" }), "Gel");
  assert.equal(refundLineDescription(balances, { invoiceItemId: "z", invoiceItemComponentId: null }), null);
});
