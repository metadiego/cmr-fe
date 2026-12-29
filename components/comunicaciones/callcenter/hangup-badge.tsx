"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { hangupBadgeVariant, type HangupPattern } from "@/lib/comunicaciones/callcenter-dashboard";

/**
 * Shared across the two missed-call lists and the Marypili daily report (cmr-be PR #995) so the
 * three screens show the exact same badge for the same pattern.
 */
export function HangupBadge({ pattern, count }: { pattern: HangupPattern | null | undefined; count?: number }) {
  const t = useTranslations("callcenter.hangup");
  const variant = hangupBadgeVariant(pattern);
  if (!variant) return null;
  const label =
    pattern === "repeat_quick_hangup" && count != null && count > 0
      ? t("repeat_quick_hangup_count", { count })
      : t(pattern as HangupPattern);
  return <Badge variant={variant}>{label}</Badge>;
}
