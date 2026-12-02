"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  buildPatientTransfer,
  chosenMatch,
  mergeConflictBlocking,
  mergeUnavailable,
  transferBlock,
  transferMissing,
  type PatientTransferPayload,
  type TransferChoice,
  type TransferMatch,
  type TransferPreview,
} from "@/lib/agenda/patient-transfer";
import type { PatientMergeBlocking } from "@/lib/api/patient-merge";
import { apiErrorLabel } from "@/lib/api/errors";
import { parseDayUTC } from "@/lib/format/fecha";
import { useEstados } from "@/hooks/use-estados";
import { FormDialog } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { StatusBadge } from "@/components/kit/status-badge";
import { MergeBlockingAlert, PastReportsAccept } from "@/components/clientes/patient-merge-notices";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

/**
 * «This patient belongs to another center» (handoff patient-from-another-center-on-booking §Maqueta):
 * shown when a booking answers 409 PATIENT_IN_OTHER_CENTER. The person merges with a match in the
 * booking's center or moves the patient; `onConfirm` repeats the booking with `patientTransfer`. An
 * error `onConfirm` throws stays here (the dialog keeps everything); the hook closes it otherwise.
 * Mount it with a new `key` for each preview: the choices start clean on every new body.
 */
export function PatientOtherCenterDialog({
  preview,
  onCancel,
  onConfirm,
}: {
  preview: TransferPreview;
  onCancel: () => void;
  onConfirm: (transfer: PatientTransferPayload) => Promise<void>;
}) {
  const t = useTranslations("appointments.transfer");
  const tRoot = useTranslations();
  const format = useFormatter();
  const { map: estados } = useEstados();

  const [choice, setChoice] = React.useState<TransferChoice>({ mode: "move" });
  const [acceptPast, setAcceptPast] = React.useState(false);
  const [acceptCancellations, setAcceptCancellations] = React.useState(false);
  const [error, setError] = React.useState<{ text: string; blocking: PatientMergeBlocking[] } | null>(null);

  const state = { preview, choice, acceptPast, acceptCancellations };
  const merging = chosenMatch(preview, choice);
  const dest = preview.destination.centerName;
  const origin = preview.patient.centerName;

  const missingLabel = { acceptCancellations: t("acceptCancellations"), acceptPastImpact: tRoot("patients.merge.acceptPastReportImpact") };
  const blockLabel = {
    moveNotAllowed: t("moveNotAllowed"),
    noPermission: t("mergeNoPermission"),
    notMergeable: t("notMergeable"),
    blocked: tRoot("patients.merge.blockedReason"),
  };
  const block = transferBlock(state);

  const { submitting, submit } = useSubmit(
    async () => {
      setError(null);
      await onConfirm(buildPatientTransfer(state));
    },
    {
      // A failure the dialog can explain stays in the dialog, never only in a toast.
      onError: (err) => {
        setError({ text: apiErrorLabel(err, tRoot), blocking: mergeConflictBlocking(err) });
        return true;
      },
    },
  );

  const day = (iso: string | null) => {
    const d = parseDayUTC(iso);
    return d ? format.dateTime(d, "dayMonthYear") : null;
  };
  const statusText = (slug: string | null) => {
    const def = slug ? estados.get(slug) : undefined;
    return def ? tRoot(def.labelKey) : null;
  };
  const joined = (parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(" · ");

  function pick(match: TransferMatch) {
    setError(null);
    setAcceptPast(false);
    setChoice(merging?.id === match.id ? { mode: "move" } : { mode: "merge", matchId: match.id });
  }

  const submitLabel = merging ? t("mergeAndBook") : preview.matches.length > 0 ? t("notSamePerson") : t("moveTo", { center: dest });

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onCancel()}
      size="xl"
      title={t("title")}
      // Moving or merging a record cancels appointments: only the button does it, never Enter.
      onSubmit={() => {}}
      actions={[{ label: submitLabel, onClick: () => submit() }]}
      submitting={submitting}
      missing={transferMissing(state).map((k) => missingLabel[k])}
      blocked={!!block}
      reason={block ? blockLabel[block] : null}
    >
      <div className="space-y-1 text-sm">
        <p className="font-medium">
          {joined([preview.patient.name, preview.patient.record && t("record", { record: preview.patient.record }), origin])}
        </p>
        <p className="text-muted-foreground">{t("bookingIn", { center: dest })}</p>
      </div>

      {preview.matches.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t("samePerson", { center: dest })}</h3>
          <ul className="space-y-2">
            {preview.matches.map((m) => {
              const why = mergeUnavailable(preview, m);
              const selected = merging?.id === m.id;
              return (
                <li key={m.id} className={`space-y-2 rounded-lg border px-3 py-2 ${selected ? "border-primary bg-primary/5" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-sm tabular-nums">
                      {joined([m.name, m.record && t("record", { record: m.record }), day(m.birthDate) && t("born", { date: day(m.birthDate)! }), m.phone])}
                    </span>
                    <StatusBadge kind="matchStrength" value={m.strength} />
                    <Button type="button" size="sm" variant={selected ? "default" : "outline"} disabled={!!why || submitting} onClick={() => pick(m)}>
                      {selected ? t("mergeSelected") : t("mergeWith")}
                    </Button>
                  </div>
                  {why && why !== "blocked" && <p className="text-xs text-muted-foreground">{blockLabel[why]}</p>}
                  {m.merge && <MergeBlockingAlert blocking={m.merge.blocking} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {merging?.merge?.pastReports?.changesPastPatientCounts && merging.merge.blocking.length === 0 && (
        <PastReportsAccept months={merging.merge.pastReports.sharedMonths} checked={acceptPast} onCheckedChange={setAcceptPast} />
      )}

      {preview.pendingTherapies.length > 0 && (
        <section className="space-y-1">
          <h3 className="text-xs font-medium text-muted-foreground">{t("therapiesMove")}</h3>
          <ul className="list-disc space-y-0.5 pl-5 text-sm">
            {preview.pendingTherapies.map((p) => (
              <li key={p.packageId}>{t("therapyLine", { product: p.productName, pending: p.pending })}</li>
            ))}
          </ul>
        </section>
      )}

      {preview.liveAppointmentsInOrigin.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t("willCancelIn", { center: origin })}</h3>
          <ul className="list-disc space-y-0.5 pl-5 text-sm tabular-nums">
            {preview.liveAppointmentsInOrigin.map((a) => (
              <li key={a.id}>{joined([day(a.date) ?? a.date, a.time?.slice(0, 5), a.typeName, statusText(a.status)])}</li>
            ))}
          </ul>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={acceptCancellations} onCheckedChange={(v) => setAcceptCancellations(v === true)} />
            {t("acceptCancellations")}
          </label>
        </section>
      )}

      {error && (
        <div className="space-y-2">
          <Alert variant="destructive">
            <AlertDescription>{error.text}</AlertDescription>
          </Alert>
          <MergeBlockingAlert blocking={error.blocking} />
        </div>
      )}
    </FormDialog>
  );
}
