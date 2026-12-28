import { test } from "node:test";
import assert from "node:assert/strict";

import {
  easterOffsetDate,
  easterSunday,
  holidayFormTypeFromFestivo,
  holidayFormTypeToRule,
  holidayRuleBadge,
  nthWeekdayOfMonth,
  resolveCalculatedHolidayDate,
} from "./holiday-rules.ts";

test("holidayFormTypeToRule: the 4 UI types map to 3 BE rules", () => {
  assert.deepEqual(holidayFormTypeToRule("date"), { rule: "date", recursAnnually: true });
  assert.deepEqual(holidayFormTypeToRule("once"), { rule: "date", recursAnnually: false });
  assert.deepEqual(holidayFormTypeToRule("easter"), { rule: "easter", recursAnnually: true });
  assert.deepEqual(holidayFormTypeToRule("nth_weekday"), { rule: "nth_weekday", recursAnnually: true });
});

test("holidayFormTypeFromFestivo: round-trips every type, defaults a missing rule to date", () => {
  assert.equal(holidayFormTypeFromFestivo({ rule: "date", recursAnnually: true }), "date");
  assert.equal(holidayFormTypeFromFestivo({ rule: "date", recursAnnually: false }), "once");
  assert.equal(holidayFormTypeFromFestivo({ rule: "easter", recursAnnually: true }), "easter");
  assert.equal(holidayFormTypeFromFestivo({ rule: "nth_weekday", recursAnnually: true }), "nth_weekday");
  assert.equal(holidayFormTypeFromFestivo({ rule: null, recursAnnually: true }), "date");
});

// Handoff's own verification dates.
test("easterSunday: known Easter Sundays", () => {
  assert.deepEqual(easterSunday(2027), { month: 3, day: 28 });
  assert.deepEqual(easterSunday(2028), { month: 4, day: 16 });
});

test("easterOffsetDate: Good Friday (-2) matches the handoff's test vectors", () => {
  assert.deepEqual(easterOffsetDate(2027, -2), { month: 3, day: 26 });
  assert.deepEqual(easterOffsetDate(2028, -2), { month: 4, day: 14 });
});

test("easterOffsetDate: Holy Thursday (-3)", () => {
  assert.deepEqual(easterOffsetDate(2027, -3), { month: 3, day: 25 });
});

// Thanksgiving = 11 / 4 (Thursday) / 4th.
test("nthWeekdayOfMonth: Thanksgiving matches the handoff's test vectors", () => {
  assert.deepEqual(nthWeekdayOfMonth(2027, 11, 4, 4), { month: 11, day: 25 });
  assert.deepEqual(nthWeekdayOfMonth(2028, 11, 4, 4), { month: 11, day: 23 });
});

test("nthWeekdayOfMonth: nth = -1 finds the LAST occurrence in the month", () => {
  // May 2027: last Monday. May has 31 days; 2027-05-31 is a Monday.
  assert.deepEqual(nthWeekdayOfMonth(2027, 5, 1, -1), { month: 5, day: 31 });
});

test("nthWeekdayOfMonth: a nonexistent 5th occurrence returns null, never a guess", () => {
  // February 2027 (28 days, not a leap year) has at most 4 of any weekday.
  assert.equal(nthWeekdayOfMonth(2027, 2, 1, 5), null);
});

test("resolveCalculatedHolidayDate: easter rule needs easterOffsetDays", () => {
  assert.deepEqual(resolveCalculatedHolidayDate({ rule: "easter", easterOffsetDays: -2 }, 2027), { month: 3, day: 26 });
  assert.equal(resolveCalculatedHolidayDate({ rule: "easter", easterOffsetDays: null }, 2027), null);
});

test("resolveCalculatedHolidayDate: nth_weekday rule needs all three fields", () => {
  assert.deepEqual(
    resolveCalculatedHolidayDate({ rule: "nth_weekday", ruleMonth: 11, ruleWeekday: 4, ruleNth: 4 }, 2027),
    { month: 11, day: 25 },
  );
  assert.equal(resolveCalculatedHolidayDate({ rule: "nth_weekday", ruleMonth: 11, ruleWeekday: 4, ruleNth: null }, 2027), null);
});

test("resolveCalculatedHolidayDate: a plain date rule has nothing to compute", () => {
  assert.equal(resolveCalculatedHolidayDate({ rule: "date" }, 2027), null);
});

test("holidayRuleBadge: easter and nth_weekday carry their own fields", () => {
  assert.deepEqual(
    holidayRuleBadge({ rule: "easter", recursAnnually: true, easterOffsetDays: -2 }),
    { kind: "easter", offsetDays: -2 },
  );
  assert.deepEqual(
    holidayRuleBadge({ rule: "nth_weekday", recursAnnually: true, ruleMonth: 11, ruleWeekday: 4, ruleNth: 4 }),
    { kind: "nth_weekday", month: 11, weekday: 4, nth: 4 },
  );
});

test("holidayRuleBadge: a plain date rule falls back to recurring/once", () => {
  assert.deepEqual(holidayRuleBadge({ rule: "date", recursAnnually: true }), { kind: "recurring" });
  assert.deepEqual(holidayRuleBadge({ rule: "date", recursAnnually: false }), { kind: "once" });
  assert.deepEqual(holidayRuleBadge({ rule: null, recursAnnually: false }), { kind: "once" });
});
