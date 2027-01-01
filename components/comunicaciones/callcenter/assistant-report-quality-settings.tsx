"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  getCallcenterSettings,
  updateCallcenterSettings,
  type CallQualitySettings,
  type CallcenterSettings,
} from "@/lib/api/callcenter";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

// «Control de calidad de Maripili» (cmr-be PR #1043): the four switches and the advanced patterns. Saves
// the whole callQuality block, built from what is already stored, so nothing else is overwritten.
export function AssistantReportQualitySettingsPanel() {
  const t = useTranslations("callcenterConfig.callQuality");
  const tRoot = useTranslations();
  const { state, refresh } = useResource(() => getCallcenterSettings(), []);
  return (
    <Panel title={t("title")} description={t("help")}>
      {state.kind === "loading" && <LoadingPanel rows={4} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
      {state.kind === "ok" && <QualityForm settings={state.data} onSaved={refresh} />}
    </Panel>
  );
}

function QualityForm({ settings, onSaved }: { settings: CallcenterSettings; onSaved: () => void }) {
  const t = useTranslations("callcenterConfig.callQuality");
  const tConfig = useTranslations("callcenterConfig");
  const initial = settings.callQuality;
  const [draft, setDraft] = React.useState<CallQualitySettings>(initial);
  const [unfinished, setUnfinished] = React.useState(initial.cutOff.unfinishedWords.join(", "));
  const [ended, setEnded] = React.useState(initial.cutOff.assistantEndedReasons.join(", "));

  const { submit } = useSubmit(
    async () => {
      await updateCallcenterSettings({
        callQuality: {
          ...draft,
          cutOff: {
            ...draft.cutOff,
            unfinishedWords: splitList(unfinished),
            assistantEndedReasons: splitList(ended),
          },
        },
      });
    },
    { successMessage: tConfig("settingsSaved"), onSuccess: onSaved },
  );

  return (
    <div className="space-y-4 p-5">
      <Switchline
        id="cq-tool-error"
        label={t("toolError")}
        hint={t("toolErrorHint")}
        checked={draft.toolError.enabled}
        onChange={(v) => setDraft({ ...draft, toolError: { ...draft.toolError, enabled: v } })}
      />
      <Switchline
        id="cq-tool-alert"
        label={t("toolErrorAlert")}
        checked={draft.toolError.alert}
        onChange={(v) => setDraft({ ...draft, toolError: { ...draft.toolError, alert: v } })}
      />
      <Switchline
        id="cq-tool-callback"
        label={t("toolErrorCallbackRequest")}
        checked={draft.toolError.callbackRequest}
        onChange={(v) => setDraft({ ...draft, toolError: { ...draft.toolError, callbackRequest: v } })}
      />
      <Switchline
        id="cq-no-callback"
        label={t("noCallbackOffered")}
        checked={draft.noCallbackOffered.enabled}
        onChange={(v) => setDraft({ ...draft, noCallbackOffered: { ...draft.noCallbackOffered, enabled: v } })}
      />
      <Switchline
        id="cq-cut-off"
        label={t("cutOff")}
        checked={draft.cutOff.enabled}
        onChange={(v) => setDraft({ ...draft, cutOff: { ...draft.cutOff, enabled: v } })}
      />
      <Switchline
        id="cq-promise"
        label={t("promiseNotKept")}
        checked={draft.promiseNotKept.enabled}
        onChange={(v) => setDraft({ ...draft, promiseNotKept: { ...draft.promiseNotKept, enabled: v } })}
      />

      <Collapsible className="rounded-md border p-3">
        <CollapsibleTrigger className="text-sm font-medium text-foreground">{t("advanced")}</CollapsibleTrigger>
        <CollapsibleContent className="mt-3 space-y-3">
          <Field label={t("errorPattern")} hint={t("patternHint")} htmlFor="cq-error-pattern">
            <Textarea
              id="cq-error-pattern"
              rows={2}
              value={draft.toolError.errorPattern}
              onChange={(e) => setDraft({ ...draft, toolError: { ...draft.toolError, errorPattern: e.target.value } })}
            />
          </Field>
          <Field label={t("goodbyePattern")} htmlFor="cq-goodbye">
            <Input
              id="cq-goodbye"
              value={draft.cutOff.goodbyePattern}
              onChange={(e) => setDraft({ ...draft, cutOff: { ...draft.cutOff, goodbyePattern: e.target.value } })}
            />
          </Field>
          <Field label={t("unfinishedWords")} hint={t("listHint")} htmlFor="cq-unfinished">
            <Input id="cq-unfinished" value={unfinished} onChange={(e) => setUnfinished(e.target.value)} />
          </Field>
          <Field label={t("assistantEndedReasons")} hint={t("listHint")} htmlFor="cq-ended">
            <Input id="cq-ended" value={ended} onChange={(e) => setEnded(e.target.value)} />
          </Field>
          <Field label={t("acceptPattern")} htmlFor="cq-accept">
            <Input
              id="cq-accept"
              value={draft.promiseNotKept.acceptPattern}
              onChange={(e) => setDraft({ ...draft, promiseNotKept: { ...draft.promiseNotKept, acceptPattern: e.target.value } })}
            />
          </Field>
        </CollapsibleContent>
      </Collapsible>

      <FormFooter primary={{ label: tConfig("save"), onClick: () => submit() }} />
    </div>
  );
}

function splitList(text: string): string[] {
  return text
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function Switchline({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Field label={label} hint={hint} htmlFor={id} className="flex items-center justify-between">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Field>
  );
}
