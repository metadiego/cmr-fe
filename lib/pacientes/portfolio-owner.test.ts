import { test } from "node:test";
import assert from "node:assert/strict";

import { NO_OWNER, NOTE_MIN_LENGTH, ownerChangeCheck, ownerIdToSend, reasonKey } from "./portfolio-owner.ts";

test("nothing chosen and no note: both missing, nothing invalid", () => {
  const c = ownerChangeCheck({ owner: "", note: "", currentOwnerId: "ana" });
  assert.deepEqual(c.filled, { owner: false, note: false });
  assert.equal(c.shortNote, false);
  assert.equal(c.sameOwner, false);
});

test("a note shorter than the minimum is filled but invalid (a reason, never 'missing')", () => {
  const c = ownerChangeCheck({ owner: "bea", note: "short", currentOwnerId: "ana" });
  assert.deepEqual(c.filled, { owner: true, note: true });
  assert.equal(c.shortNote, true);
  assert.equal(NOTE_MIN_LENGTH, 10);
  // Spaces do not count toward the minimum, as in the BE.
  assert.equal(ownerChangeCheck({ owner: "bea", note: "   abc    ", currentOwnerId: null }).shortNote, true);
  assert.equal(ownerChangeCheck({ owner: "bea", note: "customer asked", currentOwnerId: null }).shortNote, false);
});

test("choosing the current owner, or nobody when there is nobody, changes nothing", () => {
  assert.equal(ownerChangeCheck({ owner: "ana", note: "", currentOwnerId: "ana" }).sameOwner, true);
  assert.equal(ownerChangeCheck({ owner: NO_OWNER, note: "", currentOwnerId: null }).sameOwner, true);
  assert.equal(ownerChangeCheck({ owner: NO_OWNER, note: "", currentOwnerId: "ana" }).sameOwner, false);
  assert.equal(ownerChangeCheck({ owner: "bea", note: "", currentOwnerId: null }).sameOwner, false);
});

test("'no owner' is sent as null", () => {
  assert.equal(ownerIdToSend(NO_OWNER), null);
  assert.equal(ownerIdToSend("bea"), "bea");
});

test("every history reason has its label key; an unknown one falls back", () => {
  for (const r of ["first_booking", "manual", "bulk_manual", "owner_deactivated", "merge", "legacy_link", "backfill", "contact_claim"]) {
    assert.equal(reasonKey(r), `portfolio.reason.${r}`);
  }
  assert.equal(reasonKey("something_new"), "portfolio.reason.other");
});

test("'Agendada por' offers front desk and operators; 'Operadora' only operators", async () => {
  const { BOOKER_FUNCTIONS, OPERATOR_FUNCTION } = await import("./portfolio-owner.ts");
  assert.equal(OPERATOR_FUNCTION, "operator");
  assert.deepEqual([...BOOKER_FUNCTIONS], ["front_desk", "operator"]);
});
