// The missed counter's own segments (cmr-be PR #1014, docs/specs/callcenter-historia-del-numero.md):
// `unattended` is the only truly actionable one; `quick_hangup` is the same neutral/atenuado tone the
// hangup-pattern badge already uses; the two recovered ones read as settled.

export type MissedVerdictBadgeVariant = "destructive" | "warning" | "success";

const VARIANT: Record<string, MissedVerdictBadgeVariant> = {
  unattended: "destructive",
  quick_hangup: "warning",
  called_back: "success",
  answered_later: "success",
};

export function missedVerdictBadgeVariant(verdict: string): MissedVerdictBadgeVariant {
  return VARIANT[verdict] ?? "warning";
}
