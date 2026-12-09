"use client";

import { useTranslations } from "next-intl";

import { setLegacySessionNumber } from "@/lib/api/frontdesk-legacy-number";
import { apiErrorMessage } from "@/lib/api/errors";
import { parseLegacySessionNumber, sessionNumberChange } from "@/lib/frontdesk/legacy-session-number";
import { useConfirm } from "@/components/kit/confirm-host";

export type SessionNotice = { ok: boolean; text: string };

/**
 * Changes a session's number, n/m (owner, 9-dec-2026, session-number-always-applies). The same flow
 * serves every service and every place that shows the number: the session cell and the format dialog.
 * Nothing is sent unless the typed number differs from the one shown and the person confirms what it
 * changes; the BE records it under their name. Resolves to the notice to keep ON SCREEN, or null when
 * nothing was sent (no change, an invalid number, or a cancel).
 */
export function useSessionNumberChange() {
  const t = useTranslations("frontdesk.sessionChange");
  const confirm = useConfirm();

  return async function apply(
    sessionId: string,
    shown: string | null | undefined,
    typed: string,
    opts: { centerId?: string; reportId?: string } = {},
  ): Promise<SessionNotice | null> {
    const change = sessionNumberChange(shown, typed);
    const parsed = parseLegacySessionNumber(typed);
    if (!change || !parsed) return null;
    const ok = await confirm({
      title: t("title"),
      description: change.from
        ? t("body", { from: change.from, to: change.to, before: change.remainingBefore ?? 0, after: change.remainingAfter })
        : t("bodyNoSession", { to: change.to, after: change.remainingAfter }),
      confirmLabel: t("confirm"),
      cancelLabel: t("cancel"),
    });
    if (!ok) return null;
    try {
      const result = await setLegacySessionNumber(sessionId, { ...parsed, reportId: opts.reportId }, opts.centerId);
      if (result.applied) return { ok: true, text: t("applied", { to: change.to, after: change.remainingAfter }) };
      const key = `reason.${result.reason ?? ""}`;
      return { ok: false, text: t("notApplied", { reason: t.has(key) ? t(key) : (result.reason ?? "—") }) };
    } catch (err) {
      return { ok: false, text: t("notApplied", { reason: apiErrorMessage(err) }) };
    }
  };
}
