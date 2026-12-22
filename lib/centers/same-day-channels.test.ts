import { test } from "node:test";
import assert from "node:assert/strict";

import { readSameDayChannels, toggleSameDayChannel } from "./same-day-channels.ts";

test("readSameDayChannels: missing field means the BE does not support it yet", () => {
  assert.equal(readSameDayChannels(undefined), null);
});

test("readSameDayChannels: null falls back to the BE default", () => {
  assert.deepEqual(readSameDayChannels(null), ["frontdesk"]);
});

test("readSameDayChannels: keeps canonical order and drops unknown values", () => {
  assert.deepEqual(readSameDayChannels(["ia", "bogus", "frontdesk"]), ["frontdesk", "ia"]);
  assert.deepEqual(readSameDayChannels([]), []);
});

test("toggleSameDayChannel: on adds in order, off removes, no duplicates", () => {
  assert.deepEqual(toggleSameDayChannel(["ia"], "callcenter", true), ["callcenter", "ia"]);
  assert.deepEqual(toggleSameDayChannel(["frontdesk", "ia"], "frontdesk", false), ["ia"]);
  assert.deepEqual(toggleSameDayChannel(["frontdesk"], "frontdesk", true), ["frontdesk"]);
});
