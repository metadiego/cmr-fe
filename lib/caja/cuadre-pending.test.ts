import { test } from "node:test";
import assert from "node:assert/strict";

import { groupPendingByStaff, pendingItemValues } from "./cuadre-pending.ts";
import type { CajaPendingItem } from "../api/caja.ts";

function item(p: Partial<CajaPendingItem> & { staffId: string }): CajaPendingItem {
  return {
    code: "CASHIER_NOT_SIGNED",
    division: "consulta",
    name: "Madeline Rivera",
    labelKey: "caja.pending.notSigned",
    params: { name: "Madeline Rivera", division: "consulta" },
    message: "not signed",
    ...p,
  };
}

test("groupPendingByStaff: keeps each cashier's items together, first-seen order, BE order within", () => {
  const a1 = item({ staffId: "a", code: "CASHIER_NO_SHEET" });
  const b1 = item({ staffId: "b", code: "CASHIER_NOT_SIGNED" });
  const a2 = item({ staffId: "a", code: "CASHIER_NOT_COUNTED" });
  assert.deepEqual(groupPendingByStaff([a1, b1, a2]), [a1, a2, b1]);
});

test("groupPendingByStaff: empty stays empty", () => {
  assert.deepEqual(groupPendingByStaff([]), []);
});

test("pendingItemValues: formats expected/counted/fund as money, division from the caller", () => {
  const v = pendingItemValues(
    item({ staffId: "a", params: { name: "Madeline Rivera", division: "consulta", expected: 120.5 } }),
    "Consulta",
  );
  assert.equal(v.name, "Madeline Rivera");
  assert.equal(v.division, "Consulta");
  assert.equal(v.expected, "$120.50");
  assert.equal(v.counted, undefined);
});

test("pendingItemValues: CASHIER_DOES_NOT_BALANCE adds total = fund + expected", () => {
  const v = pendingItemValues(
    item({ staffId: "a", code: "CASHIER_DOES_NOT_BALANCE", params: { name: "x", division: "general", fund: 50, expected: 100, counted: 140, difference: -10 } }),
    "Servicios & Productos",
  );
  assert.equal(v.fund, "$50.00");
  assert.equal(v.expected, "$100.00");
  assert.equal(v.total, "$150.00");
  assert.equal(v.counted, "$140.00");
});

test("pendingItemValues: a shortfall (negative difference) signs 'falta', with the absolute amount", () => {
  const v = pendingItemValues(item({ staffId: "a", params: { name: "x", division: "general", difference: -10 } }), "Servicios & Productos");
  assert.equal(v.sign, "falta");
  assert.equal(v.absDifference, "$10.00");
});

test("pendingItemValues: a surplus (positive difference) signs 'sobra'", () => {
  const v = pendingItemValues(item({ staffId: "a", params: { name: "x", division: "general", difference: 10 } }), "Servicios & Productos");
  assert.equal(v.sign, "sobra");
  assert.equal(v.absDifference, "$10.00");
});
