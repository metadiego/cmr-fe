import { test } from "node:test";
import assert from "node:assert/strict";

import { MONEY_PICKERS, withCurrent } from "./money-pickers.ts";

// Owner, 28-nov-2026 (cmr-be docs/specs/money-pickers-functions.md).
test("seller, cashier and refunds list Front desk + Billing + Cashier + Gerente; by function only", () => {
  assert.deepEqual([...MONEY_PICKERS.seller.functions], ["front_desk", "billing", "cashier", "manager"]);
  assert.deepEqual([...MONEY_PICKERS.refund.functions], ["front_desk", "billing", "cashier", "manager"]);
  for (const p of Object.values(MONEY_PICKERS)) assert.deepEqual(Object.keys(p), ["functions"]);
});

test("withCurrent keeps whoever the record has now, even without the functions, under «others», so the picker shows them", () => {
  const list = [{ id: "a", name: "Ana", lastName: null }];
  assert.deepEqual(withCurrent(list, { id: "z", name: "Zoe Ruiz" }), [
    { id: "a", name: "Ana", lastName: null },
    { id: "z", name: "Zoe Ruiz", lastName: null, worksHere: false },
  ]);
  assert.equal(withCurrent(list, { id: "a", name: "Ana" }), list);
  assert.equal(withCurrent(list, { id: null, name: "x" }), list);
  assert.equal(withCurrent(list, null), list);
});
