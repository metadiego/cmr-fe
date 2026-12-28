import test from "node:test";
import assert from "node:assert/strict";

import { emptyReport, isWebAddress, pageUrlInvalid, reportMissing, reportsQuery, toPayload } from "./report-form.ts";

const labels = { severity: "How bad", description: "What", pageUrl: "Page" };
const PAGE = "https://app.example.com/billing/invoices";

test("a new report is an issue about the current page and still needs how bad and what", () => {
  assert.deepEqual(reportMissing(emptyReport(PAGE), labels), ["How bad", "What"]);
});

test("an issue needs the page; spaces are not a description", () => {
  const f = { ...emptyReport(" "), severity: "minor" as const, description: "  " };
  assert.deepEqual(reportMissing(f, labels), ["What", "Page"]);
});

test("a feature needs only the description", () => {
  assert.deepEqual(reportMissing({ ...emptyReport(""), type: "feature", description: "Excel" }, labels), []);
});

test("only http(s) addresses are accepted", () => {
  assert.equal(isWebAddress(PAGE), true);
  assert.equal(isWebAddress("http://localhost:8080/admin"), true);
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "app.example.com", ""]) assert.equal(isWebAddress(bad), false, bad);
  assert.equal(isWebAddress(`https://a.com/${"x".repeat(2000)}`), false);
});

test("an empty page is missing, not invalid", () => {
  assert.equal(pageUrlInvalid(emptyReport("")), false);
  assert.equal(pageUrlInvalid(emptyReport("nope")), true);
});

test("changing an issue into a feature does not send how bad it was", () => {
  const f = { ...emptyReport(""), type: "feature" as const, severity: "blocking" as const, description: " Excel " };
  assert.deepEqual(toPayload(f), { type: "feature", urgent: false, description: "Excel" });
});

test("the list asks only for the filters in use", () => {
  assert.equal(reportsQuery({ status: "open", type: "", assignedTo: "none", page: 2 }), "page=2&limit=25&status=open&assignedTo=none");
});
