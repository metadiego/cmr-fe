import { test } from "node:test";
import assert from "node:assert/strict";

import { canCloseForm } from "./close.ts";

test("an ordinary form closes when idle", () => {
  assert.equal(canCloseForm({}), true);
});

test("no form closes while saving", () => {
  assert.equal(canCloseForm({ submitting: true }), false);
});

test("a required form never closes, idle or saving", () => {
  assert.equal(canCloseForm({ required: true }), false);
  assert.equal(canCloseForm({ required: true, submitting: true }), false);
});
