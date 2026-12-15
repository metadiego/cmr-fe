import { test } from "node:test";
import assert from "node:assert/strict";

import { CLAIM_CHANNELS, claimChannelsOf, toggleClaimChannel } from "./claim-channels.ts";

test("front desk is never offered as a claim channel (cmr-be #744 refuses it)", () => {
  assert.deepEqual([...CLAIM_CHANNELS], ["callcenter", "webhook", "ia"]);
  assert.equal((CLAIM_CHANNELS as readonly string[]).includes("frontdesk"), false);
});

test("a center's saved list keeps only the offered channels, in the offered order", () => {
  assert.deepEqual(claimChannelsOf(["webhook", "callcenter"]), ["callcenter", "webhook"]);
  // A value the setting no longer offers (front desk) is dropped, never shown as ticked.
  assert.deepEqual(claimChannelsOf(["frontdesk", "ia"]), ["ia"]);
  assert.deepEqual(claimChannelsOf(undefined), []);
});

test("ticking adds the channel once, unticking removes it; order stays the offered one", () => {
  assert.deepEqual(toggleClaimChannel(["webhook"], "callcenter", true), ["callcenter", "webhook"]);
  assert.deepEqual(toggleClaimChannel(["callcenter", "webhook"], "callcenter", true), ["callcenter", "webhook"]);
  assert.deepEqual(toggleClaimChannel(["callcenter", "webhook"], "webhook", false), ["callcenter"]);
});
