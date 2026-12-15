import { test } from "node:test";
import assert from "node:assert/strict";

import { MONEY_PICKERS } from "./money-pickers.ts";

// Owner, 28-nov-2026 (cmr-be docs/specs/money-pickers-functions.md).
test("seller, cashier and refunds list Front desk + Billing + Cashier + Gerente; by function only", () => {
  assert.deepEqual([...MONEY_PICKERS.seller.functions], ["front_desk", "billing", "cashier", "manager"]);
  assert.deepEqual([...MONEY_PICKERS.refund.functions], ["front_desk", "billing", "cashier", "manager"]);
  for (const p of Object.values(MONEY_PICKERS)) assert.deepEqual(Object.keys(p), ["functions"]);
});

