import { test } from "node:test";
import assert from "node:assert/strict";

import { addDays, groupCallbackRequests, isOverdue, pendingBadgeText } from "./callback-requests.ts";

const row = (id: string, promisedDate: string | null) => ({ id, promisedDate });

test("addDays crosses month and year boundaries", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(addDays("2026-01-01", -1), "2025-12-31");
});

test("isOverdue is only true for a promised day before today", () => {
  assert.equal(isOverdue("2026-12-30", "2026-12-31"), true);
  assert.equal(isOverdue("2026-12-31", "2026-12-31"), false);
  assert.equal(isOverdue(null, "2026-12-31"), false);
});

test("groupCallbackRequests orders overdue, today, tomorrow, later, then no day", () => {
  const groups = groupCallbackRequests(
    [row("a", null), row("b", "2027-01-05"), row("c", "2027-01-01"), row("d", "2026-12-30"), row("e", "2026-12-31"), row("f", "2027-01-02")],
    "2026-12-31",
  );
  assert.deepEqual(
    groups.map((g) => [g.kind, g.date, g.items.map((i) => i.id)]),
    [
      ["overdue", "2026-12-30", ["d"]],
      ["today", "2026-12-31", ["e"]],
      ["tomorrow", "2027-01-01", ["c"]],
      ["date", "2027-01-02", ["f"]],
      ["date", "2027-01-05", ["b"]],
      ["noDay", null, ["a"]],
    ],
  );
});

test("groupCallbackRequests keeps the BE order inside a day and omits empty groups", () => {
  const groups = groupCallbackRequests([row("x", "2027-01-03"), row("y", "2027-01-03")], "2026-12-31");
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].items.map((i) => i.id), ["x", "y"]);
  assert.deepEqual(groupCallbackRequests([], "2026-12-31"), []);
});

test("pendingBadgeText hides zero and caps large counts", () => {
  assert.equal(pendingBadgeText(0), null);
  assert.equal(pendingBadgeText(7), "7");
  assert.equal(pendingBadgeText(120), "99+");
});
