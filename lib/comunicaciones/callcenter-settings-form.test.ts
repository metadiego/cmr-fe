import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isValidDayRange,
  isValidHHMM,
  isValidLagAlertMinutes,
  isValidMinCallsForRate,
  isValidBookingWindowMinutes,
  isValidQuickHangupSeconds,
  isValidRepeatHangupMin,
  alertCenterChoice,
  alertCenterFromChoice,
  NO_ALERT_CENTER,
} from "./callcenter-settings-form.ts";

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

// One call center (cmr-be be#910): the settings are one set, no center to pick. «Who gets the alert» is a
// center or nobody (`alertCenterId: null`); the select needs a non-empty value for «nobody».
test("alertCenterChoice: a center id shows as itself, null as the «nobody» option", () => {
  assert.equal(alertCenterChoice("bay"), "bay");
  assert.equal(alertCenterChoice(null), NO_ALERT_CENTER);
});

test("alertCenterFromChoice: the «nobody» option saves null, a center saves its id", () => {
  assert.equal(alertCenterFromChoice(NO_ALERT_CENTER), null);
  assert.equal(alertCenterFromChoice("cag"), "cag");
});

test("alertCenterChoice: a saved center the person cannot see still round-trips unchanged", () => {
  assert.equal(alertCenterFromChoice(alertCenterChoice("gone")), "gone");
});

// cmr-be be#910: `bookingWindowMinutes` 1..120 whole minutes, default 10.
test("isValidBookingWindowMinutes: within 1-120 whole minutes", () => {
  assert.equal(isValidBookingWindowMinutes(1), true);
  assert.equal(isValidBookingWindowMinutes(10), true);
  assert.equal(isValidBookingWindowMinutes(120), true);
});

test("isValidBookingWindowMinutes: outside the range, or not a whole minute, is invalid", () => {
  assert.equal(isValidBookingWindowMinutes(0), false);
  assert.equal(isValidBookingWindowMinutes(121), false);
  assert.equal(isValidBookingWindowMinutes(2.5), false);
  assert.equal(isValidBookingWindowMinutes(NaN), false);
});

// cmr-be PR #995: `quickHangupSeconds` 0..60 whole seconds, default 5.
test("isValidQuickHangupSeconds: within 0-60 whole seconds", () => {
  assert.equal(isValidQuickHangupSeconds(0), true);
  assert.equal(isValidQuickHangupSeconds(5), true);
  assert.equal(isValidQuickHangupSeconds(60), true);
});

test("isValidQuickHangupSeconds: outside the range, or not a whole second, is invalid", () => {
  assert.equal(isValidQuickHangupSeconds(-1), false);
  assert.equal(isValidQuickHangupSeconds(61), false);
  assert.equal(isValidQuickHangupSeconds(5.5), false);
  assert.equal(isValidQuickHangupSeconds(NaN), false);
});

// cmr-be PR #995: `repeatHangupMin` 2..20 whole repeats, default 2.
test("isValidRepeatHangupMin: within 2-20 whole repeats", () => {
  assert.equal(isValidRepeatHangupMin(2), true);
  assert.equal(isValidRepeatHangupMin(20), true);
});

test("isValidRepeatHangupMin: outside the range, or not a whole repeat, is invalid", () => {
  assert.equal(isValidRepeatHangupMin(1), false);
  assert.equal(isValidRepeatHangupMin(21), false);
  assert.equal(isValidRepeatHangupMin(2.5), false);
  assert.equal(isValidRepeatHangupMin(NaN), false);
});
