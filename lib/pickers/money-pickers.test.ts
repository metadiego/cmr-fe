import { test } from "node:test";
import assert from "node:assert/strict";

import { MONEY_PICKERS, withCurrent } from "./money-pickers.ts";

// Owner, 28-nov-2026 (cmr-be docs/specs/money-pickers-functions.md).
test("seller and cashier list Front desk + Billing + Cashier; refunds add the Gerente access role", () => {
  assert.deepEqual([...MONEY_PICKERS.seller.functions], ["front_desk", "billing", "cashier"]);
  assert.deepEqual([...MONEY_PICKERS.seller.accessRoles], []);
  assert.deepEqual([...MONEY_PICKERS.refund.functions], ["front_desk", "billing", "cashier"]);
  assert.deepEqual([...MONEY_PICKERS.refund.accessRoles], ["manager"]);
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
