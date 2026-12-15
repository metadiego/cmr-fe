"use client";

import { useTranslations } from "next-intl";

import { setLegacySessionNumber } from "@/lib/api/frontdesk-legacy-number";
import { apiErrorMessage } from "@/lib/api/errors";
import { parseLegacySessionNumber, sessionNumberMessage } from "@/lib/frontdesk/legacy-session-number";
import { useConfirm } from "@/components/kit/confirm-host";

export type SessionNotice = { ok: boolean; text: string };

/**
 * Changes a session's number, n/m, on any service (owner, 9-dec-2026; cmr-be #867,
 * docs/specs/session-number-always-applies-handoff.md). One flow for the session cell and the format
 * dialog: a dry run first, and if the BE would apply it, a confirmation built from what it would change
 * (package, sessions left before → after, under whose name); then the real call. Resolves to the notice
 * to keep ON SCREEN, or null when nothing was written and nothing needs saying (invalid input, cancel).
 */
export function useSessionNumberChange() {
  const t = useTranslations("frontdesk.sessionNumber");
  const confirm = useConfirm();

  return async function apply(
    sessionId: string,
    shown: string | null | undefined,
    typed: string,
    opts: { centerId?: string; reportId?: string } = {},
  ): Promise<SessionNotice | null> {
    const parsed = parseLegacySessionNumber(typed);
    if (!parsed) return null;
    const body = { ...parsed, reportId: opts.reportId };
    const say = (m: ReturnType<typeof sessionNumberMessage>): SessionNotice => ({ ok: m.ok, text: t(m.key, m.params) });
    try {
      const preview = await setLegacySessionNumber(sessionId, { ...body, dryRun: true }, opts.centerId);
      const asked = sessionNumberMessage(preview, "preview", shown);
      if (!asked.ok) return say(asked); // a refusal: say why, nothing to confirm
      const ok = await confirm({
        title: t("title"),
        description: t(asked.key, asked.params),
        confirmLabel: t("confirmButton"),
        cancelLabel: t("cancel"),
      });
      if (!ok) return null;
      return say(sessionNumberMessage(await setLegacySessionNumber(sessionId, body, opts.centerId), "result", shown));
    } catch (err) {
      return { ok: false, text: t("failed", { reason: apiErrorMessage(err) }) };
    }
  };
}
