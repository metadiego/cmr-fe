"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { missingFields } from "@/lib/forms/missing";
import { parseLegacySessionNumber, sessionNumberChange } from "@/lib/frontdesk/legacy-session-number";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { Input } from "@/components/ui/input";
import { useSessionNumberChange, type SessionNotice } from "@/components/frontdesk/use-session-number-change";

// «Cambiar número de sesión» from the session cell, for EVERY service (owner, 9-dec-2026: «debe funcionar
// en todos»). The person types the n/m they know is right; the shared flow confirms what it changes and the
// BE records it under their name. The outcome stays in the dialog until they close it.
export function SessionNumberDialog({
  open,
  onOpenChange,
  sessionId,
  shown,
  centerId,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  /** The number the system shows now ("11/12"), or anything else when it shows none. */
  shown: string;
  centerId?: string;
  onChanged?: () => void;
}) {
  const t = useTranslations("frontdesk.sessionChange");
  const apply = useSessionNumberChange();
  const initial = parseLegacySessionNumber(shown) ? shown : "";
  const [form, setForm] = useDialogForm(() => ({ typed: initial, notice: null as SessionNotice | null }), open, sessionId);
  const [busy, setBusy] = React.useState(false);

  const typed = form.typed.trim();
  const valid = parseLegacySessionNumber(typed) != null;
  const change = sessionNumberChange(shown, typed);
  const missing = form.notice ? [] : missingFields([[t("field"), typed !== ""]]);
  const reason = form.notice ? null : typed !== "" && !valid ? t("invalid") : valid && !change ? t("same") : null;

  async function submit() {
    if (form.notice) return onOpenChange(false);
    setBusy(true);
    try {
      const notice = await apply(sessionId, shown, typed, { centerId });
      if (!notice) return; // cancelled in the confirmation: keep what was typed
      setForm({ notice });
      if (notice.ok) onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={t("dialogTitle")}
      description={t("dialogHelp")}
      onSubmit={submit}
      submitting={busy}
      submitLabel={form.notice ? t("close") : t("submit")}
      missing={missing}
      reason={reason}
      blocked={!form.notice && typed !== "" && !change}
    >
      <p className="text-sm text-muted-foreground">
        {t("current")} <span className="font-medium text-foreground tabular-nums">{parseLegacySessionNumber(shown) ? shown : "—"}</span>
      </p>
      <Field label={t("field")} hint={t("fieldHint")} htmlFor="session-number" required>
        <Input
          id="session-number"
          inputMode="numeric"
          placeholder="n/m"
          className="tabular-nums"
          value={form.typed}
          disabled={!!form.notice}
          onChange={(e) => setForm({ typed: e.target.value })}
        />
      </Field>
      {form.notice && (
        <p role="status" className={form.notice.ok ? "rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm" : "rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm"}>
          {form.notice.text}
        </p>
      )}
    </FormDialog>
  );
}
