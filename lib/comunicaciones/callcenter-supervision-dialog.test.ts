import { test } from "node:test";
import assert from "node:assert/strict";

import { SUPERVISION_DIALOG_CLASS } from "./callcenter-supervision-dialog.ts";

test("SUPERVISION_DIALOG_CLASS: fills the full viewport width at every breakpoint, not just below sm", () => {
  assert.match(SUPERVISION_DIALOG_CLASS, /\bw-screen\b/);
  assert.match(SUPERVISION_DIALOG_CLASS, /\bh-screen\b/);
  // The bare `max-w-none` alone cannot beat the base DialogContent's `sm:max-w-md` at >=640px —
  // the `sm:` variant must be overridden by its own matching variant.
  assert.match(SUPERVISION_DIALOG_CLASS, /(^|\s)max-w-none(\s|$)/);
  assert.match(SUPERVISION_DIALOG_CLASS, /\bsm:max-w-none\b/);
});
