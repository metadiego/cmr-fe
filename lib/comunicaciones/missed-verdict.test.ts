import { test } from "node:test";
import assert from "node:assert/strict";

import { missedVerdictBadgeVariant } from "./missed-verdict.ts";

test("missedVerdictBadgeVariant: unattended is the only danger tone — it's the only actionable one", () => {
  assert.equal(missedVerdictBadgeVariant("unattended"), "destructive");
});

test("missedVerdictBadgeVariant: the two recovered verdicts read as settled", () => {
  assert.equal(missedVerdictBadgeVariant("called_back"), "success");
  assert.equal(missedVerdictBadgeVariant("answered_later"), "success");
});

test("missedVerdictBadgeVariant: quick_hangup is neutral/atenuado, and an unknown verdict falls back the same way", () => {
  assert.equal(missedVerdictBadgeVariant("quick_hangup"), "warning");
  assert.equal(missedVerdictBadgeVariant("something_new"), "warning");
});
