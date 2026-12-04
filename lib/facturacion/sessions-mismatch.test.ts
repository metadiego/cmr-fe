import { test } from "node:test";
import assert from "node:assert/strict";

import { sessionsMismatch } from "./sessions-mismatch.ts";

test("9 charged, 12 sessions typed -> warns with both numbers", () => {
  assert.deepEqual(sessionsMismatch({ quantity: 9, sessions: 12, sessionsPerUnit: null }), {
    expected: 9,
    actual: 12,
  });
});

test("GLP-1: 1 unit x 4 sessionsPerUnit = 4 -> no warning", () => {
  assert.equal(sessionsMismatch({ quantity: 1, sessions: 4, sessionsPerUnit: 4 }), null);
});

test("laser line with multipliers is never compared, even if it looks mismatched", () => {
  assert.equal(
    sessionsMismatch({ quantity: 1, sessions: 9, sessionsPerUnit: null, hasMultipliers: true }),
    null,
  );
});

test("line without a sessions value yet -> no warning", () => {
  assert.equal(sessionsMismatch({ quantity: 9, sessions: null, sessionsPerUnit: null }), null);
  assert.equal(sessionsMismatch({ quantity: 9, sessions: undefined, sessionsPerUnit: null }), null);
});

test("exact match -> no warning", () => {
  assert.equal(sessionsMismatch({ quantity: 9, sessions: 9, sessionsPerUnit: null }), null);
  assert.equal(sessionsMismatch({ quantity: 2, sessions: 8, sessionsPerUnit: 4 }), null);
});
