"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  getCallcenterSettings,
  updateCallcenterSettings,
  type CallcenterSettings,
  type InterestedLeadSettings,
} from "@/lib/api/callcenter";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Switch } from "@/components/ui/switch";

// "Interesado que no agendó" (cmr-be PR #1022): its own Panel so the call center page stays under
// the 600-line ceiling. outcomes/topicKinds are echoed back unchanged; only the two switches are edited here.
export function InterestedLeadSettingsPanel() {
  const t = useTranslations("callcenterConfig.interestedLead");
  const tRoot = useTranslations();
  const { state, refresh } = useResource(() => getCallcenterSettings(), []);

  return (
    <Panel title={t("title")} description={t("help")}>
      {state.kind === "loading" && <LoadingPanel rows={2} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
      {state.kind === "ok" && <InterestedLeadSettingsForm settings={state.data} onSaved={refresh} />}
    </Panel>
  );
}

function InterestedLeadSettingsForm({ settings, onSaved }: { settings: CallcenterSettings; onSaved: () => void }) {
  const t = useTranslations("callcenterConfig.interestedLead");
  const tConfig = useTranslations("callcenterConfig");
  const initial: InterestedLeadSettings = settings.interestedLead;
  const [enabled, setEnabled] = React.useState(initial.enabled);
  const [prioritize, setPrioritize] = React.useState(initial.prioritize);

  const { submit } = useSubmit(
    async () => {
      await updateCallcenterSettings({
        interestedLead: { ...initial, enabled, prioritize },
      });
    },
    { successMessage: tConfig("settingsSaved"), onSuccess: onSaved },
  );

  return (
    <div className="space-y-4 p-5">
      <Field label={t("enabled")} hint={t("enabledHint")} htmlFor="il-enabled" className="flex items-center justify-between">
        <Switch id="il-enabled" checked={enabled} onCheckedChange={setEnabled} />
      </Field>

      <Field label={t("prioritize")} hint={t("prioritizeHint")} htmlFor="il-prioritize" className="flex items-center justify-between">
        <Switch id="il-prioritize" checked={prioritize} disabled={!enabled} onCheckedChange={setPrioritize} />
      </Field>

      <FormFooter primary={{ label: tConfig("save"), onClick: () => submit() }} />
    </div>
  );
}
