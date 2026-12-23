import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildSettingsPatch,
  hasSettingsChanges,
  settingsDiff,
  subjectPrefixCheck,
} from "./count-reports-settings.ts";
import type { CountReportSettings } from "@/lib/api/inventory-count-reports";

function settings(overrides: Partial<CountReportSettings> = {}): CountReportSettings {
  return {
    clinicId: "c1",
    clinicName: "Caguas",
    subjectPrefix: "ic",
    whatsappChatIds: ["1@g.us"],
    allowedSenders: ["nurse@example.com"],
    notifyManagers: false,
    managerRecipients: [],
    aliases: [{ mention: "bpc", productId: "p1" }],
    ...overrides,
  };
}

test("subjectPrefixCheck: empty is valid (means no prefix)", () => {
  assert.deepEqual(subjectPrefixCheck(""), { value: "", invalid: false });
  assert.deepEqual(subjectPrefixCheck("   "), { value: "", invalid: false });
});

test("subjectPrefixCheck: 1-10 alnum chars valid", () => {
  assert.deepEqual(subjectPrefixCheck("ic"), { value: "ic", invalid: false });
  assert.deepEqual(subjectPrefixCheck("abcdefghij"), { value: "abcdefghij", invalid: false });
});

test("subjectPrefixCheck: too long or with symbols is invalid", () => {
  assert.equal(subjectPrefixCheck("abcdefghijk").invalid, true);
  assert.equal(subjectPrefixCheck("ic-1").invalid, true);
  assert.equal(subjectPrefixCheck("ic 1").invalid, true);
});

test("buildSettingsPatch: no edits → empty patch", () => {
  const s = settings();
  assert.deepEqual(buildSettingsPatch(s, { ...s }), {});
  assert.equal(hasSettingsChanges(buildSettingsPatch(s, { ...s })), false);
});

test("buildSettingsPatch: scalar change only", () => {
  const prev = settings();
  const edited = settings({ subjectPrefix: "ib" });
  assert.deepEqual(buildSettingsPatch(prev, edited), { subjectPrefix: "ib" });
});

test("buildSettingsPatch: reordered array is NOT a change", () => {
  const prev = settings({ allowedSenders: ["a@x.com", "b@x.com"] });
  const edited = settings({ allowedSenders: ["b@x.com", "a@x.com"] });
  assert.deepEqual(buildSettingsPatch(prev, edited), {});
});

test("buildSettingsPatch: added sender IS a change", () => {
  const prev = settings({ allowedSenders: ["a@x.com"] });
  const edited = settings({ allowedSenders: ["a@x.com", "b@x.com"] });
  assert.deepEqual(buildSettingsPatch(prev, edited), { allowedSenders: ["a@x.com", "b@x.com"] });
});

test("buildSettingsPatch: alias productId change is a change", () => {
  const prev = settings({ aliases: [{ mention: "bpc", productId: "p1" }] });
  const edited = settings({ aliases: [{ mention: "bpc", productId: "p2" }] });
  assert.deepEqual(buildSettingsPatch(prev, edited), { aliases: [{ mention: "bpc", productId: "p2" }] });
});

test("buildSettingsPatch: alias mapped to null (\"no descuenta\") is a change", () => {
  const prev = settings({ aliases: [{ mention: "bpc", productId: "p1" }] });
  const edited = settings({ aliases: [{ mention: "bpc", productId: null }] });
  assert.deepEqual(buildSettingsPatch(prev, edited), { aliases: [{ mention: "bpc", productId: null }] });
});

test("settingsDiff: only lists changed fields, with previous/current", () => {
  const prev = settings();
  const patch = { subjectPrefix: "ib", notifyManagers: true };
  assert.deepEqual(settingsDiff(prev, patch), [
    { field: "subjectPrefix", previous: "ic", current: "ib" },
    { field: "notifyManagers", previous: false, current: true },
  ]);
});

test("settingsDiff: empty patch → empty diff", () => {
  assert.deepEqual(settingsDiff(settings(), {}), []);
});
