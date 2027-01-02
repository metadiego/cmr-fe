"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  CATALOG_PRODUCT_TYPES,
  getCallcenterSettings,
  updateCallcenterSettings,
  type CallcenterSettings,
  type CatalogProductType,
} from "@/lib/api/callcenter";
import {
  isValidAssistantReportRecipients,
  isValidCatalogProductTypes,
  isValidEvaluationGuidelines,
  isValidQuickHangupSeconds,
} from "@/lib/comunicaciones/assistant-daily-report";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
  const [managementRecipients, setManagementRecipients] = React.useState<string[]>(initial.managementRecipients);
  const [sendAt, setSendAt] = React.useState(initial.sendAt);
  const [quickHangupSeconds, setQuickHangupSeconds] = React.useState(String(initial.quickHangupSeconds));
  const [evaluationEnabled, setEvaluationEnabled] = React.useState(initial.evaluationEnabled);
  const [evaluationGuidelines, setEvaluationGuidelines] = React.useState(initial.evaluationGuidelines);
  const [catalogProductTypes, setCatalogProductTypes] = React.useState<CatalogProductType[]>(initial.catalogProductTypes);

  const quickHangupN = Number(quickHangupSeconds);
  const invalidRecipients = !isValidAssistantReportRecipients(recipients);
  const invalidManagement = !isValidAssistantReportRecipients(managementRecipients);
  const invalidQuickHangup = !isValidQuickHangupSeconds(quickHangupN);
  const invalidGuidelines = !isValidEvaluationGuidelines(evaluationGuidelines);
  const invalidProductTypes = !isValidCatalogProductTypes(catalogProductTypes);
  const reason = invalidRecipients || invalidManagement
    ? t("recipientsInvalid")
    : invalidQuickHangup
      ? t("quickHangupSecondsInvalid")
      : invalidGuidelines
        ? t("evaluationGuidelinesInvalid")
        : invalidProductTypes
          ? t("catalogProductTypesInvalid")
          : null;

  function toggleProductType(type: CatalogProductType, checked: boolean) {
    setCatalogProductTypes((prev) => (checked ? [...prev, type] : prev.filter((t2) => t2 !== type)));
  }

  const { submitting, submit } = useSubmit(
    async () => {
      await updateCallcenterSettings({
        assistantDailyReport: {
          ...settings.assistantDailyReport,
          enabled,
          recipients,
          managementRecipients,
          sendAt,
          quickHangupSeconds: quickHangupN,
          evaluationEnabled,
          evaluationGuidelines,
          catalogProductTypes,
        },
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

      <Field
        label={t("managementRecipients")}
        htmlFor="ar-management-recipients"
        hint={t("managementRecipientsHint")}
        error={invalidManagement ? t("recipientsInvalid") : null}
      >
        <ChipsInput id="ar-management-recipients" values={managementRecipients} onChange={setManagementRecipients} placeholder="correo@ejemplo.com" />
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

      <div className="border-t pt-4">
        <h3 className="text-sm font-semibold text-foreground">{t("evaluationSectionTitle")}</h3>

        <Field label={t("evaluationEnabled")} htmlFor="ar-evaluation-enabled" className="mt-3 flex items-center justify-between">
          <Switch id="ar-evaluation-enabled" checked={evaluationEnabled} onCheckedChange={setEvaluationEnabled} />
        </Field>

        <Field
          label={t("evaluationGuidelines")}
          htmlFor="ar-evaluation-guidelines"
          hint={t("evaluationGuidelinesHint")}
          error={invalidGuidelines ? t("evaluationGuidelinesInvalid") : null}
          className="mt-3"
        >
          <Textarea
            id="ar-evaluation-guidelines"
            rows={5}
            maxLength={4000}
            value={evaluationGuidelines}
            aria-invalid={invalidGuidelines}
            onChange={(e) => setEvaluationGuidelines(e.target.value)}
          />
        </Field>

        <Field label={t("catalogProductTypes")} hint={t("catalogProductTypesHint")} error={invalidProductTypes ? t("catalogProductTypesInvalid") : null} className="mt-3">
          <div className="flex flex-wrap gap-4">
            {CATALOG_PRODUCT_TYPES.map((type) => (
              <label key={type} className="group/field flex items-center gap-2 text-sm">
                <Checkbox
                  checked={catalogProductTypes.includes(type)}
                  onCheckedChange={(checked) => toggleProductType(type, checked === true)}
                />
                {t(`catalogProductType.${type}`)}
              </label>
            ))}
          </div>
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
