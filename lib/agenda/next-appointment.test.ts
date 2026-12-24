import { test } from "node:test";
import assert from "node:assert/strict";

import { addDaysToDay, skipSundayClient } from "./next-appointment.ts";

test("addDaysToDay crosses months and years without a timezone shift", () => {
  assert.equal(addDaysToDay("2026-11-04", 30), "2026-12-04");
  assert.equal(addDaysToDay("2026-12-25", 7), "2027-01-01");
  assert.equal(addDaysToDay("2026-03-01", -1), "2026-02-28");
});

test("skipSundayClient: a weekday candidate is left alone", () => {
  // 2026-12-21 is a Monday.
  assert.equal(skipSundayClient("2026-12-21"), "2026-12-21");
});

test("skipSundayClient: a Sunday moves to the next day (the BE still corrects holidays on save)", () => {
  // 2026-12-20 is a Sunday.
  assert.equal(skipSundayClient("2026-12-20"), "2026-12-21");
});

