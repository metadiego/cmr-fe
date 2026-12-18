import { test } from "node:test";
import assert from "node:assert/strict";

import { parseLegacySessionNumber } from "./legacy-session-number.ts";

test("a valid n/m with n ≤ m parses to {number, total}", () => {
  assert.deepEqual(parseLegacySessionNumber("5/12"), { number: 5, total: 12 });
  assert.deepEqual(parseLegacySessionNumber("1/1"), { number: 1, total: 1 });
});

test("whitespace around a valid n/m is trimmed", () => {
  assert.deepEqual(parseLegacySessionNumber("  5/12  "), { number: 5, total: 12 });
});

test("n > m is rejected even though both are valid numbers", () => {
  assert.equal(parseLegacySessionNumber("13/12"), null);
});

test("zero or negative on either side is rejected", () => {
  assert.equal(parseLegacySessionNumber("0/12"), null);
  assert.equal(parseLegacySessionNumber("5/0"), null);
});

test("blank, missing slash, non-numeric or decimal text is not a session number", () => {
  for (const v of ["", "—", "5", "5/", "/12", "5/12/3", "a/b", "5.5/12", null, undefined]) {
    assert.equal(parseLegacySessionNumber(v), null);
  }
});

test("sessionNumberChange describes a real change and ignores none", async () => {
  const { sessionNumberChange } = await import("./legacy-session-number.ts");
  assert.deepEqual(sessionNumberChange("12/12", "11/12"), { from: "12/12", to: "11/12", remainingBefore: 1, remainingAfter: 2 });
  assert.deepEqual(sessionNumberChange("—", " 3/6 "), { from: null, to: "3/6", remainingBefore: null, remainingAfter: 4 });
  assert.equal(sessionNumberChange("11/12", "11/12"), null);
  assert.equal(sessionNumberChange("11/12", "13/12"), null);
  assert.equal(sessionNumberChange("11/12", ""), null);
});

test("sessionNumberMessage picks the confirmation, the result and the refusals of the handoff", async () => {
  const { sessionNumberMessage } = await import("./legacy-session-number.ts");
  const lp = { from: null, to: "11/12", product: "Láser LI001", remainingBefore: 1, remainingAfter: 2, actorName: "Berkaira" };
  const preview = sessionNumberMessage({ applied: false, wouldApply: true, from: null, labelParams: lp }, "preview", "12/12");
  assert.equal(preview.key, "confirm");
  assert.equal(preview.ok, true);
  assert.equal(preview.params.from, "12/12"); // the screen's number fills a null `from`
  assert.equal(sessionNumberMessage({ applied: false, wouldApply: true, labelParams: lp }, "preview", "—").key, "confirmNoFrom");
  assert.equal(sessionNumberMessage({ applied: true, labelParams: lp }, "result", "12/12").key, "applied");
  assert.equal(sessionNumberMessage({ applied: false, wouldApply: true, created: true, labelParams: lp }, "preview", "—").key, "confirmCreate");
  assert.equal(sessionNumberMessage({ applied: true, created: true, labelParams: lp }, "result", "—").key, "created");
  assert.equal(sessionNumberMessage({ applied: false, wouldApply: false, reason: "unsafe", detail: "package_closed" }, "preview", "1/2").key, "reason.unsafe.package_closed");
  assert.equal(sessionNumberMessage({ applied: false, reason: "below_recorded" }, "result", "1/2").key, "reason.below_recorded");
  const odd = sessionNumberMessage({ applied: false, reason: "something_new" }, "result", "1/2");
  assert.deepEqual([odd.key, odd.ok], ["reason.generic", false]);
});

test("sessionNumberMessage: invoice_package has its own message", async () => {
  const { sessionNumberMessage } = await import("./legacy-session-number.ts");
  const m = sessionNumberMessage({ applied: false, wouldApply: false, reason: "invoice_package", labelParams: { from: "1/6", to: "2/3", product: "Ondas de Choque" } }, "preview", "1/6");
  assert.deepEqual([m.key, m.ok, m.params.product], ["reason.invoice_package", false, "Ondas de Choque"]);
});

test("withInvoicePackagesSwitch keeps the rest of the center layer", async () => {
  const { withInvoicePackagesSwitch } = await import("./legacy-session-number.ts");
  const layer = { colors: { primary: "#000" }, frontdesk: { attendRequiresPackage: true } };
  assert.deepEqual(withInvoicePackagesSwitch(layer, true), {
    colors: { primary: "#000" },
    frontdesk: { attendRequiresPackage: true, sessionNumberCorrectsInvoicePackages: true },
  });
  assert.deepEqual(withInvoicePackagesSwitch({}, false), { frontdesk: { sessionNumberCorrectsInvoicePackages: false } });
});
