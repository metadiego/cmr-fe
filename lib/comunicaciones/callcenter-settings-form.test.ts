import { test } from "node:test";
import assert from "node:assert/strict";

import { isValidDayRange, isValidHHMM, isValidLagAlertMinutes, isValidMinCallsForRate, settingsCenter } from "./callcenter-settings-form.ts";

test("isValidHHMM: accepts zero-padded 24h times", () => {
  assert.equal(isValidHHMM("08:00"), true);
  assert.equal(isValidHHMM("23:59"), true);
  assert.equal(isValidHHMM("00:00"), true);
});

test("isValidHHMM: rejects out-of-range hours/minutes and malformed strings", () => {
  assert.equal(isValidHHMM("24:00"), false);
  assert.equal(isValidHHMM("08:60"), false);
  assert.equal(isValidHHMM("8:00"), false);
  assert.equal(isValidHHMM("08-00"), false);
  assert.equal(isValidHHMM(""), false);
});

test("isValidDayRange: start before end is valid", () => {
  assert.equal(isValidDayRange("08:00", "18:00"), true);
});

test("isValidDayRange: equal or reversed times are invalid — a zero/negative-width window", () => {
  assert.equal(isValidDayRange("08:00", "08:00"), false);
  assert.equal(isValidDayRange("18:00", "08:00"), false);
});

test("isValidDayRange: a malformed time on either side is invalid", () => {
  assert.equal(isValidDayRange("8:00", "18:00"), false);
  assert.equal(isValidDayRange("08:00", "25:00"), false);
});

test("isValidLagAlertMinutes: within 5-720 whole minutes", () => {
  assert.equal(isValidLagAlertMinutes(30), true);
  assert.equal(isValidLagAlertMinutes(5), true);
  assert.equal(isValidLagAlertMinutes(720), true);
});

test("isValidLagAlertMinutes: outside the range, or not a whole minute, is invalid", () => {
  assert.equal(isValidLagAlertMinutes(4), false);
  assert.equal(isValidLagAlertMinutes(721), false);
  assert.equal(isValidLagAlertMinutes(30.5), false);
  assert.equal(isValidLagAlertMinutes(NaN), false);
});

test("isValidMinCallsForRate: within 1-1000 whole calls", () => {
  assert.equal(isValidMinCallsForRate(10), true);
  assert.equal(isValidMinCallsForRate(1), true);
  assert.equal(isValidMinCallsForRate(1000), true);
});

test("isValidMinCallsForRate: outside the range, or not a whole call, is invalid", () => {
  assert.equal(isValidMinCallsForRate(0), false);
  assert.equal(isValidMinCallsForRate(1001), false);
  assert.equal(isValidMinCallsForRate(5.5), false);
  assert.equal(isValidMinCallsForRate(NaN), false);
});

// The settings are still kept per center until cmr-be callcenter-redesign PR 2 (one set for the whole
// call center); the lines are already one list. The settings panel opens on the working center when the
// person has it, else on their first center, and has none when they have no center.
test("settingsCenter: the working center when it is one of the person's", () => {
  const centers = [{ id: "bay" }, { id: "cag" }];
  assert.equal(settingsCenter(centers, "cag", null), "cag");
});

test("settingsCenter: a center picked on the panel wins over the working one", () => {
  const centers = [{ id: "bay" }, { id: "cag" }];
  assert.equal(settingsCenter(centers, "cag", "bay"), "bay");
});

test("settingsCenter: the first center when the working one is not theirs or there is none (top bar on «Ambos»)", () => {
  const centers = [{ id: "bay" }, { id: "cag" }];
  assert.equal(settingsCenter(centers, "other", null), "bay");
  assert.equal(settingsCenter(centers, null, null), "bay");
  assert.equal(settingsCenter(centers, null, "gone"), "bay");
});

test("settingsCenter: no centers, no settings center", () => {
  assert.equal(settingsCenter([], "bay", "bay"), null);
});
