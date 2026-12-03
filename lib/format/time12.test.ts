import { test } from "node:test";
import assert from "node:assert/strict";

import { wallClockDate } from "./time12.ts";

// The boundary cases the handoff asks for: 00:xx (midnight), 12:xx (noon), 13:xx (just past noon).
test("wallClockDate anchors 00:xx at UTC midnight", () => {
  const d = wallClockDate("00:15");
  assert.equal(d.getUTCHours(), 0);
  assert.equal(d.getUTCMinutes(), 15);
});

test("wallClockDate anchors 12:xx at UTC noon", () => {
  const d = wallClockDate("12:00");
  assert.equal(d.getUTCHours(), 12);
  assert.equal(d.getUTCMinutes(), 0);
});

test("wallClockDate anchors 13:xx (just past noon)", () => {
  const d = wallClockDate("13:05");
  assert.equal(d.getUTCHours(), 13);
  assert.equal(d.getUTCMinutes(), 5);
});

test("wallClockDate drops seconds", () => {
  const d = wallClockDate("07:30:00");
  assert.equal(d.getUTCHours(), 7);
  assert.equal(d.getUTCMinutes(), 30);
});

// End-to-end with the real Intl options "wallClockTime" (i18n/formats.ts) sets, so a change to
// either side of that pairing fails this test, not just a display somewhere in the app.
const OPTS = { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" } as const;
const en = (time: string) => new Intl.DateTimeFormat("en-US", OPTS).format(wallClockDate(time));

test("midnight is 12:00 AM", () => {
  assert.equal(en("00:15"), "12:15 AM");
});

test("noon is 12:00 PM", () => {
  assert.equal(en("12:00"), "12:00 PM");
});

test("13:05 is 1:05 PM", () => {
  assert.equal(en("13:05"), "1:05 PM");
});
