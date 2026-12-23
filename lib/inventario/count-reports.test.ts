import { test } from "node:test";
import assert from "node:assert/strict";

import { countReportIssueCount, countReportListParams, type CountReportFiltersState } from "./count-reports.ts";
import type { CountReportComparison } from "@/lib/api/inventory-count-reports";

function comparison(overrides: Partial<CountReportComparison> = {}): CountReportComparison {
  return {
    day: "2026-12-20",
    status: "matched",
    lines: [],
    internalChecks: [],
    systemOnly: [],
    hints: [],
    ...overrides,
  };
}

test("countReportIssueCount: null comparison → 0", () => {
  assert.equal(countReportIssueCount(null), 0);
});

test("countReportIssueCount: counts difference/unmapped lines, failed checks, and systemOnly", () => {
  const c = comparison({
    lines: [
      { mention: "a", sku: null, name: null, mappedBy: null, reported: { takenOut: null, placed: null, used: null, stored: null, totalInStock: null }, system: { applied: null, closing: null }, usedDifference: null, stockDifference: null, status: "match", note: null },
      { mention: "b", sku: null, name: null, mappedBy: null, reported: { takenOut: null, placed: null, used: null, stored: null, totalInStock: null }, system: { applied: null, closing: null }, usedDifference: null, stockDifference: null, status: "difference", note: null },
      { mention: "c", sku: null, name: null, mappedBy: null, reported: { takenOut: null, placed: null, used: null, stored: null, totalInStock: null }, system: { applied: null, closing: null }, usedDifference: null, stockDifference: null, status: "unmapped", note: null },
    ],
    internalChecks: [
      { mention: "a", kind: "units", start: 1, used: 1, end: 0, expectedEnd: 0, ok: true },
      { mention: "b", kind: "units", start: 1, used: 1, end: 0, expectedEnd: 1, ok: false },
    ],
    systemOnly: [{ sku: "X1", name: "Producto X", applied: 2 }],
  });
  assert.equal(countReportIssueCount(c), 4);
});

test("countReportIssueCount: ignored/not_compared lines never count as issues", () => {
  const c = comparison({
    lines: [
      { mention: "a", sku: null, name: null, mappedBy: null, reported: { takenOut: null, placed: null, used: null, stored: null, totalInStock: null }, system: { applied: null, closing: null }, usedDifference: null, stockDifference: null, status: "ignored", note: null },
      { mention: "b", sku: null, name: null, mappedBy: null, reported: { takenOut: null, placed: null, used: null, stored: null, totalInStock: null }, system: { applied: null, closing: null }, usedDifference: null, stockDifference: null, status: "not_compared", note: null },
    ],
  });
  assert.equal(countReportIssueCount(c), 0);
});

function filters(overrides: Partial<CountReportFiltersState> = {}): CountReportFiltersState {
  return { from: "", to: "", status: "", source: "", centerIds: [], page: 1, ...overrides };
}

test("countReportListParams: empty filters → only page/limit", () => {
  assert.deepEqual(countReportListParams(filters()), { from: undefined, to: undefined, status: undefined, source: undefined, centerIds: undefined, page: 1, limit: 50 });
});

test("countReportListParams: every filter set → carried through", () => {
  const f = filters({ from: "2026-12-01", to: "2026-12-20", status: "differences", source: "whatsapp", centerIds: ["c1", "c2"], page: 3 });
  assert.deepEqual(countReportListParams(f), {
    from: "2026-12-01",
    to: "2026-12-20",
    status: "differences",
    source: "whatsapp",
    centerIds: ["c1", "c2"],
    page: 3,
    limit: 50,
  });
});
