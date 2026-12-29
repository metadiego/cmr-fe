import { test } from "node:test";
import assert from "node:assert/strict";

import { cutConflicts, sellerRows } from "./sales-cuts.ts";

test("cutConflicts: billing group never goes with product, hour or payment method", () => {
  for (const other of ["product", "hour", "paymentMethod"] as const) {
    assert.equal(cutConflicts(["billingGroup"], other), true);
    assert.equal(cutConflicts([other], "billingGroup"), true);
  }
});
test("cutConflicts: product never goes with what reads the payments", () => {
  assert.equal(cutConflicts(["product"], "hour"), true);
  assert.equal(cutConflicts(["paymentMethod"], "product"), true);
});
test("cutConflicts: everything else combines, and a chosen cut can always be removed", () => {
  assert.equal(cutConflicts(["billingGroup", "clinic"], "month"), false);
  assert.equal(cutConflicts(["hour"], "paymentMethod"), false);
  assert.equal(cutConflicts(["billingGroup"], "billingGroup"), false);
  assert.equal(cutConflicts([], "product"), false);
});

const row = (seller: string | null, label: string | null, net: number) => ({
  group: { seller }, labels: { seller: label }, invoices: 1, patients: 1, gross: net + 5, refunds: 5, net,
});

test("sellerRows: seller, name and NET, in the order the API sends", () => {
  assert.deepEqual(sellerRows({ rows: [row("s1", "Ana", 300.5), row(null, null, 40), row("s2", null, -10)] }), [
    { userId: "s1", name: "Ana", total: 300.5 },
    { userId: null, name: null, total: 40 },
    { userId: "s2", name: null, total: -10 },
  ]);
});
