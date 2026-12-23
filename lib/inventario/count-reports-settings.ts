import type { CountReportAlias, CountReportSettings, CountReportSettingsPatch } from "@/lib/api/inventory-count-reports";

// The settings form: `subjectPrefix` is 1–10 letters/digits, or empty (the BE's own range).
export function subjectPrefixCheck(raw: string): { value: string; invalid: boolean } {
  const s = raw.trim();
  if (!s) return { value: "", invalid: false };
  return { value: s, invalid: !/^[A-Za-z0-9]{1,10}$/.test(s) };
}

function sameArray(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const as = [...a].sort();
  const bs = [...b].sort();
  return as.every((v, i) => v === bs[i]);
}

function sameAliases(a: CountReportAlias[], b: CountReportAlias[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((x, i) => x.mention === b[i].mention && x.productId === b[i].productId);
}

// Only what changed — the BE merges a settings PUT in (except `aliases`, which it always replaces
// whole), so sending the rest back unchanged is harmless but sending less is clearer to read back
// in an audit trail and in the diff shown before saving.
export function buildSettingsPatch(
  previous: CountReportSettings,
  edited: CountReportSettings,
): CountReportSettingsPatch {
  const patch: CountReportSettingsPatch = {};
  if (previous.subjectPrefix !== edited.subjectPrefix) patch.subjectPrefix = edited.subjectPrefix;
  if (previous.notifyManagers !== edited.notifyManagers) patch.notifyManagers = edited.notifyManagers;
  if (!sameArray(previous.whatsappChatIds, edited.whatsappChatIds)) patch.whatsappChatIds = edited.whatsappChatIds;
  if (!sameArray(previous.allowedSenders, edited.allowedSenders)) patch.allowedSenders = edited.allowedSenders;
  if (!sameArray(previous.managerRecipients, edited.managerRecipients)) patch.managerRecipients = edited.managerRecipients;
  if (!sameAliases(previous.aliases, edited.aliases)) patch.aliases = edited.aliases;
  return patch;
}

export function hasSettingsChanges(patch: CountReportSettingsPatch): boolean {
  return Object.keys(patch).length > 0;
}

export type SettingsDiffEntry =
  | { field: "subjectPrefix"; previous: string; current: string }
  | { field: "notifyManagers"; previous: boolean; current: boolean }
  | { field: "whatsappChatIds"; previous: string[]; current: string[] }
  | { field: "allowedSenders"; previous: string[]; current: string[] }
  | { field: "managerRecipients"; previous: string[]; current: string[] }
  | { field: "aliases"; previous: CountReportAlias[]; current: CountReportAlias[] };

// Before/after per changed field (owner's own requirement: show what is about to change, not just a
// generic "save?"), fed into a confirm() prompt. Pure so the "which fields changed" logic has one
// definition shared by the diff shown and the patch actually sent.
export function settingsDiff(previous: CountReportSettings, patch: CountReportSettingsPatch): SettingsDiffEntry[] {
  const out: SettingsDiffEntry[] = [];
  if (patch.subjectPrefix !== undefined)
    out.push({ field: "subjectPrefix", previous: previous.subjectPrefix, current: patch.subjectPrefix });
  if (patch.notifyManagers !== undefined)
    out.push({ field: "notifyManagers", previous: previous.notifyManagers, current: patch.notifyManagers });
  if (patch.whatsappChatIds !== undefined)
    out.push({ field: "whatsappChatIds", previous: previous.whatsappChatIds, current: patch.whatsappChatIds });
  if (patch.allowedSenders !== undefined)
    out.push({ field: "allowedSenders", previous: previous.allowedSenders, current: patch.allowedSenders });
  if (patch.managerRecipients !== undefined)
    out.push({ field: "managerRecipients", previous: previous.managerRecipients, current: patch.managerRecipients });
  if (patch.aliases !== undefined) out.push({ field: "aliases", previous: previous.aliases, current: patch.aliases });
  return out;
}
