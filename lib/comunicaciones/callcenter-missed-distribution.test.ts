import { test } from "node:test";
import assert from "node:assert/strict";

import {
  changedMissedWeights,
  estimatedSharePercent,
  isValidMissedDoNotCallDays,
  isValidMissedStaleDays,
  isValidMissedStaleMaxPerPass,
  isValidMissedWeight,
  missedShareDiffTone,
} from "./callcenter-missed-distribution.ts";

test("isValidMissedWeight: 0..100, half-steps allowed, NaN/Infinity rejected", () => {
  assert.equal(isValidMissedWeight(0), true);
  assert.equal(isValidMissedWeight(100), true);
  assert.equal(isValidMissedWeight(1.5), true);
  assert.equal(isValidMissedWeight(-1), false);
  assert.equal(isValidMissedWeight(100.5), false);
  assert.equal(isValidMissedWeight(NaN), false);
});

test("isValidMissedStaleDays: 0..30 integer, 0 = off is still valid", () => {
  assert.equal(isValidMissedStaleDays(0), true);
  assert.equal(isValidMissedStaleDays(30), true);
  assert.equal(isValidMissedStaleDays(31), false);
  assert.equal(isValidMissedStaleDays(2.5), false);
  assert.equal(isValidMissedStaleDays(-1), false);
});

test("isValidMissedStaleMaxPerPass: 1..500 integer", () => {
  assert.equal(isValidMissedStaleMaxPerPass(1), true);
  assert.equal(isValidMissedStaleMaxPerPass(500), true);
  assert.equal(isValidMissedStaleMaxPerPass(0), false);
  assert.equal(isValidMissedStaleMaxPerPass(501), false);
});

test("isValidMissedDoNotCallDays: 0..3650 integer, 0 = forever is still valid", () => {
  assert.equal(isValidMissedDoNotCallDays(0), true);
  assert.equal(isValidMissedDoNotCallDays(3650), true);
  assert.equal(isValidMissedDoNotCallDays(3651), false);
  assert.equal(isValidMissedDoNotCallDays(2.5), false);
  assert.equal(isValidMissedDoNotCallDays(-1), false);
});

test("estimatedSharePercent: her weight over the on-duty pool's total", () => {
  const pool = [
    { weight: 1, onDuty: true },
    { weight: 2, onDuty: true },
    { weight: 5, onDuty: false },
  ];
  assert.equal(estimatedSharePercent(1, pool), 33.3);
  assert.equal(estimatedSharePercent(2, pool), 66.7);
});

test("estimatedSharePercent: null with nobody on duty, or every one of them at weight 0", () => {
  assert.equal(estimatedSharePercent(1, [{ weight: 1, onDuty: false }]), null);
  assert.equal(
    estimatedSharePercent(1, [
      { weight: 0, onDuty: true },
      { weight: 0, onDuty: true },
    ]),
    null,
  );
});

test("changedMissedWeights: only rows whose edited weight actually differs", () => {
  const original = [
    { staffId: "a", weight: 1 },
    { staffId: "b", weight: 2 },
    { staffId: "c", weight: 1 },
  ];
  const edited = new Map([
    ["a", 1], // unchanged
    ["b", 0], // excluded
    // "c" never touched
  ]);
  assert.deepEqual(changedMissedWeights(original, edited), [{ staffId: "b", weight: 0 }]);
});

test("missedShareDiffTone: over by more than 5 points = amber, under = blue, within band = none", () => {
  assert.equal(missedShareDiffTone(32.5, 25), "over");
  assert.equal(missedShareDiffTone(18, 25), "under");
  assert.equal(missedShareDiffTone(27, 25), null);
  assert.equal(missedShareDiffTone(50, null), null);
});
