"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  getCallcenterSettings,
  updateCallcenterSettings,
  type CallcenterSettings,
  type ReportScreenKey,
  type ReportSectionKey,
} from "@/lib/api/callcenter";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const SECTIONS: ReportSectionKey[] = ["headline", "appointments", "priorityCallbacks", "callsToReview", "sms", "footer"];
const SCREENS: ReportScreenKey[] = ["booked", "sms", "patientDesk", "sentEmails"];

// «Qué lleva el correo» (cmr-be PR #1043): the sections, the list sizes and the links the mail names.
// Saves the whole assistantDailyReport block, built from what is already stored.
export function AssistantReportLayoutSettingsPanel() {
  const t = useTranslations("callcenterConfig.reportLayout");
  const tRoot = useTranslations();
  const { state, refresh } = useResource(() => getCallcenterSettings(), []);
  return (
    <Panel title={t("title")} description={t("help")}>
      {state.kind === "loading" && <LoadingPanel rows={4} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
      {state.kind === "ok" && <LayoutForm settings={state.data} onSaved={refresh} />}
    </Panel>
  );
}

function LayoutForm({ settings, onSaved }: { settings: CallcenterSettings; onSaved: () => void }) {
  const t = useTranslations("callcenterConfig.reportLayout");
  const tConfig = useTranslations("callcenterConfig");
  const saved = settings.assistantDailyReport;
  const [sections, setSections] = React.useState(saved.sections);
  const [priorityListMax, setPriorityListMax] = React.useState(String(saved.priorityListMax));
  const [transcriptLines, setTranscriptLines] = React.useState(String(saved.transcriptExcerptLines));
  const [smsMax, setSmsMax] = React.useState(String(saved.smsConversationsMax));
  const [tools, setTools] = React.useState(saved.locationSmsTools.join(", "));
  const [appBaseUrl, setAppBaseUrl] = React.useState(saved.appBaseUrl);
  const [callLinkTemplate, setCallLinkTemplate] = React.useState(saved.callLinkTemplate);
  const [screenPaths, setScreenPaths] = React.useState(saved.screenPaths);

  const inRange = (v: string, min: number, max: number) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max;
  };
  const invalidPriority = !inRange(priorityListMax, 1, 200);
  const invalidLines = !inRange(transcriptLines, 1, 20);
  const invalidSms = !inRange(smsMax, 1, 100);
  const reason = invalidPriority ? t("priorityInvalid") : invalidLines ? t("linesInvalid") : invalidSms ? t("smsInvalid") : null;

  const { submit } = useSubmit(
    async () => {
      await updateCallcenterSettings({
        assistantDailyReport: {
          ...saved,
          sections,
          priorityListMax: Number(priorityListMax),
          transcriptExcerptLines: Number(transcriptLines),
          smsConversationsMax: Number(smsMax),
          locationSmsTools: tools.split(",").map((x) => x.trim()).filter(Boolean),
          appBaseUrl: appBaseUrl.trim(),
          callLinkTemplate: callLinkTemplate.trim(),
          screenPaths,
        },
      });
    },
    { successMessage: tConfig("settingsSaved"), onSuccess: onSaved },
  );

  return (
    <div className="space-y-4 p-5">
      {SECTIONS.map((key) => (
        <Field key={key} label={t(`sections.${key}`)} htmlFor={`rl-${key}`} className="flex items-center justify-between">
          <Switch
            id={`rl-${key}`}
            checked={sections[key]}
            onCheckedChange={(v) => setSections({ ...sections, [key]: v })}
          />
        </Field>
      ))}

      <div className="grid grid-cols-3 gap-3">
        <Field label={t("priorityListMax")} htmlFor="rl-priority" error={invalidPriority ? t("priorityInvalid") : null}>
          <Input id="rl-priority" type="number" min={1} max={200} value={priorityListMax} onChange={(e) => setPriorityListMax(e.target.value)} />
        </Field>
        <Field label={t("transcriptExcerptLines")} htmlFor="rl-lines" error={invalidLines ? t("linesInvalid") : null}>
          <Input id="rl-lines" type="number" min={1} max={20} value={transcriptLines} onChange={(e) => setTranscriptLines(e.target.value)} />
        </Field>
        <Field label={t("smsConversationsMax")} htmlFor="rl-sms" error={invalidSms ? t("smsInvalid") : null}>
          <Input id="rl-sms" type="number" min={1} max={100} value={smsMax} onChange={(e) => setSmsMax(e.target.value)} />
        </Field>
      </div>

      <Collapsible className="rounded-md border p-3">
        <CollapsibleTrigger className="text-sm font-medium text-foreground">{t("advanced")}</CollapsibleTrigger>
        <CollapsibleContent className="mt-3 space-y-3">
          <Field label={t("locationSmsTools")} hint={t("listHint")} htmlFor="rl-tools">
            <Input id="rl-tools" value={tools} onChange={(e) => setTools(e.target.value)} />
          </Field>
          <Field label={t("appBaseUrl")} hint={t("appBaseUrlHint")} htmlFor="rl-base">
            <Input id="rl-base" type="url" value={appBaseUrl} onChange={(e) => setAppBaseUrl(e.target.value)} />
          </Field>
          <Field label={t("callLinkTemplate")} hint={t("callLinkTemplateHint")} htmlFor="rl-call">
            <Input id="rl-call" value={callLinkTemplate} onChange={(e) => setCallLinkTemplate(e.target.value)} />
          </Field>
          {SCREENS.map((key) => (
            <Field key={key} label={t(`screenPaths.${key}`)} htmlFor={`rl-screen-${key}`}>
              <Input
                id={`rl-screen-${key}`}
                value={screenPaths[key]}
                onChange={(e) => setScreenPaths({ ...screenPaths, [key]: e.target.value })}
              />
            </Field>
          ))}
        </CollapsibleContent>
      </Collapsible>

      <FormFooter primary={{ label: tConfig("save"), onClick: () => submit() }} reason={reason} blocked={reason !== null} />
    </div>
  );
}
