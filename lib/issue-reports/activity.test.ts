import test from "node:test";
import assert from "node:assert/strict";

import { initialsOf, lastActivity, newestFirst } from "./activity.ts";

const c = (createdAt: string) => ({ createdAt });
const [T1, T2, T3] = ["2026-12-28T10:00:00.000Z", "2026-12-28T11:00:00.000Z", "2026-12-29T09:00:00.000Z"];

test("comments are shown newest first and the original list is left alone", () => {
  const list = [c(T1), c(T3), c(T2)];
  assert.deepEqual(newestFirst(list), [c(T3), c(T2), c(T1)]);
  assert.deepEqual(list, [c(T1), c(T3), c(T2)]);
});

test("the last update is the later of the report's change and its last comment", () => {
  assert.equal(lastActivity({ updatedAt: T1, comments: [] }).toISOString(), T1);
  assert.equal(lastActivity({ updatedAt: T1, comments: [c(T1), c(T2)] }).toISOString(), T2);
  assert.equal(lastActivity({ updatedAt: T3, comments: [c(T2)] }).toISOString(), T3);
});

test("initials come from the first and last word, and a missing name has none", () => {
  assert.equal(initialsOf("ana maría ruiz"), "AR");
  assert.equal(initialsOf("Master"), "M");
  assert.equal(initialsOf(null), "—");
});
