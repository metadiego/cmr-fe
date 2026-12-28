"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { getCallcenterSettings, updateCallcenterSettings, type CallcenterSettings } from "@/lib/api/callcenter";
import { isValidAssistantReportRecipients, isValidQuickHangupSeconds } from "@/lib/comunicaciones/assistant-daily-report";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { TimePicker } from "@/components/ui/time-picker";
import { ChipsInput } from "@/components/kit/chips-input";

// "Informe diario de Marypili" (cmr-be PR #986, handoff-informe-diario-maripili.md): off by default,
// its own Panel so this screen (already at the 600-line new-file ceiling for its other sections)
// doesn't grow a bare page.tsx further.
export function AssistantReportSettingsPanel() {
  const t = useTranslations("callcenterConfig.assistantReport");
  const tRoot = useTranslations();
  const { state, refresh } = useResource(() => getCallcenterSettings(), []);

  return (
    <Panel title={t("title")} description={t("help")}>
      {state.kind === "loading" && <LoadingPanel rows={3} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
      {state.kind === "ok" && <AssistantReportSettingsForm settings={state.data} onSaved={refresh} />}
    </Panel>
  );
}

function AssistantReportSettingsForm({
  settings,
  onSaved,
}: {
  settings: CallcenterSettings;
  onSaved: () => void;
}) {
  const t = useTranslations("callcenterConfig.assistantReport");
  const tConfig = useTranslations("callcenterConfig");
  const initial = settings.assistantDailyReport;
  const [enabled, setEnabled] = React.useState(initial.enabled);
  const [recipients, setRecipients] = React.useState<string[]>(initial.recipients);
  const [sendAt, setSendAt] = React.useState(initial.sendAt);
  const [quickHangupSeconds, setQuickHangupSeconds] = React.useState(String(initial.quickHangupSeconds));

  const quickHangupN = Number(quickHangupSeconds);
  const invalidRecipients = !isValidAssistantReportRecipients(recipients);
  const invalidQuickHangup = !isValidQuickHangupSeconds(quickHangupN);
  const reason = invalidRecipients ? t("recipientsInvalid") : invalidQuickHangup ? t("quickHangupSecondsInvalid") : null;

  const { submitting, submit } = useSubmit(
    async () => {
      await updateCallcenterSettings({
        assistantDailyReport: { enabled, recipients, sendAt, quickHangupSeconds: quickHangupN },
      });
    },
    { successMessage: t("saved"), onSuccess: onSaved },
  );

  return (
    <div className="space-y-4 p-5">
      <Field label={t("enabled")} htmlFor="ar-enabled" className="flex items-center justify-between">
        <Switch id="ar-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </Field>

      <Field label={t("recipients")} htmlFor="ar-recipients" hint={t("recipientsHint")} error={invalidRecipients ? t("recipientsInvalid") : null}>
        <ChipsInput id="ar-recipients" values={recipients} onChange={setRecipients} placeholder="correo@ejemplo.com" />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("sendAt")} htmlFor="ar-send-at">
          <TimePicker id="ar-send-at" value={sendAt} onChange={setSendAt} />
        </Field>
        <Field
          label={t("quickHangupSeconds")}
          htmlFor="ar-quick-hangup"
          hint={t("quickHangupSecondsHint")}
          error={invalidQuickHangup ? t("quickHangupSecondsInvalid") : null}
        >
          <Input
            id="ar-quick-hangup"
            type="number"
            min={1}
            max={120}
            value={quickHangupSeconds}
            aria-invalid={invalidQuickHangup}
            onChange={(e) => setQuickHangupSeconds(e.target.value)}
          />
        </Field>
      </div>

      <FormFooter
        primary={{ label: tConfig("save"), onClick: () => submit() }}
        reason={reason}
        blocked={!!reason}
        submitting={submitting}
      />
    </div>
  );
}
