"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { getSmsSettings, putSmsSettings, type SmsSettings } from "@/lib/api/comunicaciones";
import { useResource } from "@/hooks/use-resource";
import { Field } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { ErrorState, LoadingPanel, Panel } from "@/components/kit/panel";
import { useSubmit } from "@/components/kit/use-submit";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

// Per center: the own SMS sender number and which country codes staff may text to (cmr-be #841,
// handoff sms-citas-agendadas addendum, verified with a real GET in production). Read with
// notifications.read; written only with notifications.config (explicit grant).
export function SmsSettingsAdmin({ centerId, canWrite }: { centerId: string; canWrite: boolean }) {
  const t = useTranslations("smsSettings");
  const res = useResource<SmsSettings[]>(() => getSmsSettings(centerId), [centerId]);
  if (res.state.kind === "loading") return <LoadingPanel rows={2} />;
  if (res.state.kind === "fail") return <ErrorState message={res.state.message} />;
  const row = res.state.data.find((r) => r.clinicId === centerId) ?? res.state.data[0];
  if (!row) return <ErrorState message={t("none")} />;
  return (
    <SettingsForm
      key={`${row.clinicId}|${row.smsFromNumber}|${row.allowedCountryCodes.join(",")}`}
      row={row}
      canWrite={canWrite}
      centerId={centerId}
      onSaved={res.reload}
    />
  );
}

function SettingsForm({
  row,
  canWrite,
  centerId,
  onSaved,
}: {
  row: SmsSettings;
  canWrite: boolean;
  centerId: string;
  onSaved: () => void;
}) {
  const t = useTranslations("smsSettings");
  const [fromNumber, setFromNumber] = React.useState(row.smsFromNumber ?? "");
  const [codesText, setCodesText] = React.useState(row.allowedCountryCodes.join(", "));
  const codes = codesText
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  const dirty = fromNumber.trim() !== (row.smsFromNumber ?? "") || codes.join(",") !== row.allowedCountryCodes.join(",");

  const { submitting, submit } = useSubmit(
    () => putSmsSettings({ clinicId: row.clinicId, smsFromNumber: fromNumber.trim() || null, allowedCountryCodes: codes }, centerId),
    {
      onSuccess: () => {
        toast.success(t("saved"));
        onSaved();
      },
    },
  );
  const reason = !dirty ? t("noChanges") : null;

  return (
    <Panel title={row.clinicName ?? t("title")} description={t("help")}>
      {!row.providerConfigured && (
        <p className="border-b border-warning/40 bg-warning/10 px-5 py-2 text-xs text-warning-foreground">
          {t("providerNotConfigured")}
        </p>
      )}
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
        <Field label={t("fromNumber")} htmlFor="sms-from-number" hint={t("fromNumberHint")}>
          <Input
            id="sms-from-number"
            value={fromNumber}
            disabled={!canWrite}
            onChange={(e) => setFromNumber(e.target.value)}
            placeholder={row.effectiveFromNumber ?? undefined}
          />
        </Field>
        <Field label={t("allowedCountryCodes")} htmlFor="sms-country-codes" hint={t("allowedCountryCodesHint")}>
          <Input
            id="sms-country-codes"
            value={codesText}
            disabled={!canWrite}
            onChange={(e) => setCodesText(e.target.value)}
            placeholder="US, PR"
          />
        </Field>
      </div>
      {codes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-5 pb-4">
          {codes.map((c) => (
            <Badge key={c} variant="outline">
              {c}
            </Badge>
          ))}
        </div>
      )}
      {canWrite ? (
        <div className="border-t px-5 py-3">
          <FormFooter primary={{ label: t("save"), onClick: () => submit() }} reason={reason} blocked={!!reason} submitting={submitting} />
        </div>
      ) : (
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t("readOnly")}</p>
      )}
    </Panel>
  );
}
