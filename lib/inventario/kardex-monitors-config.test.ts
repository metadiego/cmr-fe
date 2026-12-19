import { test } from "node:test";
import assert from "node:assert/strict";

import { monitorAllEstimated, monitorText, monitorDuplicate, monitorSlug, readKardexMonitors, withKardexMonitors } from "./kardex-monitors-config.ts";

const m = { productId: "p1", slug: "infiltrations", name: "Infiltraciones", compositeProductIds: ["k1", "k2"] };

test("readKardexMonitors: reads valid rows, skips junk, empty list = any composite", () => {
  assert.deepEqual(readKardexMonitors(null), []);
  assert.deepEqual(readKardexMonitors({ inventory: { kardexMonitors: "x" } }), []);
  const out = readKardexMonitors({ inventory: { kardexMonitors: [m, { slug: "no-product" }, { productId: "p2", slug: "any", compositeProductIds: [] }] } });
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], m);
  assert.deepEqual(out[1], { productId: "p2", slug: "any", name: "", compositeProductIds: null });
});

test("withKardexMonitors keeps the rest of the layer", () => {
  const layer = { colors: { primary: "#000" }, inventory: { other: 1, kardexMonitors: [] } };
  assert.deepEqual(withKardexMonitors(layer, [m]), { colors: { primary: "#000" }, inventory: { other: 1, kardexMonitors: [m] } });
});

test("monitorSlug and monitorDuplicate", () => {
  assert.equal(monitorSlug("Infiltraciones Rodilla"), "infiltraciones_rodilla");
  assert.equal(monitorDuplicate([m], { ...m }, null), true);
  assert.equal(monitorDuplicate([m], { ...m }, 0), false);
  assert.equal(monitorDuplicate([m], { ...m, slug: "other" }, null), false);
});

test("monitorAllEstimated: only when every row is estimated", () => {
  assert.equal(monitorAllEstimated([]), false);
  assert.equal(monitorAllEstimated([{ estimated: true }, { estimated: true }]), true);
  assert.equal(monitorAllEstimated([{ estimated: true }, { estimated: false }]), false);
  assert.equal(monitorAllEstimated([{}]), false);
});

test("monitorText: strings, numbers and named objects; never an object as text", () => {
  assert.equal(monitorText("ANA RUIZ"), "ANA RUIZ");
  assert.equal(monitorText(102676), "102676");
  assert.equal(monitorText({ id: "x", name: "ANA RUIZ" }), "ANA RUIZ");
  assert.equal(monitorText({ id: "x" }), null);
  assert.equal(monitorText(null), null);
  assert.equal(monitorText(""), null);
});
