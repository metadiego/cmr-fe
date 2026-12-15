import { test } from "node:test";
import assert from "node:assert/strict";

import { balances, serviceBalanceCsv, SUMMARY_COUNTS, visibleCounts } from "./service-balance.ts";
import type { ServiceBalancePatient, ServiceBalanceSummary } from "../api/service-balance.ts";

const zero = { purchased: 0, received: 0, applied: 0, refunded: 0, transferred: 0, replaced: 0, pending: 0 };
const npt = { ...zero, purchased: 88, applied: 60, refunded: 1, pending: 27 };
const summary: ServiceBalanceSummary = {
  rows: [{ ...npt, productId: "p", sku: "CMALA01", productName: "NPT Stem Cells", clinicId: "c", clinicName: "CMR Caguas", patientCount: 32, purchaseCount: 33 }],
  totals: { ...npt, patientCount: 32, purchaseCount: 33 },
};
const t = (k: string) => k;

test("Recibido and Reemplazado hide when they are 0 across the result, and show otherwise", () => {
  assert.deepEqual(visibleCounts(SUMMARY_COUNTS, npt), ["purchased", "applied", "pending", "refunded", "transferred"]);
  assert.deepEqual(visibleCounts(SUMMARY_COUNTS, { ...npt, received: 2 }), ["purchased", "received", "applied", "pending", "refunded", "transferred"]);
});

test("the row identity: purchased + received = applied + refunded + transferred + pending + replaced", () => {
  assert.equal(balances(npt), true);
  assert.equal(balances({ ...npt, pending: 26 }), false);
});

test("the CSV: header, one line per summary row and the totals, in the screen's columns", () => {
  const rows = serviceBalanceCsv(summary, [], t);
  assert.deepEqual(rows[0], ["col.service", "col.sku", "col.clinic", "col.patients", "col.purchases", "col.purchased", "col.applied", "col.pending", "col.refunded", "col.transferred"]);
  assert.deepEqual(rows[1], ["NPT Stem Cells", "CMALA01", "CMR Caguas", 32, 33, 88, 60, 27, 1, 0]);
  assert.deepEqual(rows[2], ["totals", "", "", 32, 33, 88, 60, 27, 1, 0]);
  assert.equal(rows.length, 3);
});

test("the CSV appends the detail, one line per purchase with the patient's name, record and clinic", () => {
  const p: ServiceBalancePatient = {
    ...zero, purchased: 3, applied: 2, pending: 1, clinicId: "c", clinicName: "CMR Caguas", patientId: "x", patientName: "Pérez, Ana",
    recordNumber: "12345", productId: "p", sku: "CMALA01", productName: "NPT Stem Cells", invoiceNumber: "C-001234",
    purchaseDate: "2026-11-03", lastAppliedDate: null, legacy: false, packageIds: [],
  };
  const rows = serviceBalanceCsv(summary, [p], t);
  assert.deepEqual(rows[3], []);
  assert.equal(rows[4][0], "col.clinic");
  assert.deepEqual(rows[5], ["CMR Caguas", "12345", "Pérez, Ana", "NPT Stem Cells", "C-001234", "2026-11-03", 3, 2, 1, 0, 0, ""]);
});

test("no summary yet, no CSV", () => {
  assert.deepEqual(serviceBalanceCsv(null, [], t), []);
});
