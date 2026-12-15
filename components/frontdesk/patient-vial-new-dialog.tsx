"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { openNewPatientVial } from "@/lib/api/patient-vial";
import { missingFields } from "@/lib/forms/missing";
import { nowLocalPR, localPRToIso } from "@/lib/format-sheet/sheet";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

// "Abrir vial nuevo" (one vial per patient, cmr-be #903/904, docs/specs/one-vial-per-patient.md): the
// patient's current vial really is finished, broken or expired — discards it and opens one new sealed
// vial in their name. It moves stock, so Enter never fires it — only the button. The 428 confirmation
// (inventory.patient_vial.open) is asked by apiFetch itself.
export type PatientVialTarget = {
  patientId: string;
  productId: string;
  warehouseId: string;
};

export function PatientVialNewDialog({
  target,
  tenant,
  onClose,
  onDone,
}: {
  target: PatientVialTarget | null;
  tenant?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("frontdesk.patientVial");
  const open = target != null
  const [form, update] = useDialogForm(
    () => ({ reason: "", effectiveDate: nowLocalPR() }),
    open,
    target ? `${target.patientId}|${target.productId}` : null,
  );

  const reasonOk = form.reason.trim().length >= 3 && form.reason.trim().length <= 500;
  const missing = missingFields([[t("reason"), reasonOk]]);
  const effectiveIso = localPRToIso(form.effectiveDate);
  // Lexicographic compare on the same "YYYY-MM-DDTHH:mm" shape sorts chronologically — avoids an
  // impure Date.now() read during render (react-hooks/purity).
  const inTheFuture = form.effectiveDate > nowLocalPR();

  const { submitting, submit } = useSubmit(
    async () => {
      if (!target) return;
      await openNewPatientVial(
        target.patientId,
        {
          productId: target.productId,
          warehouseId: target.warehouseId,
          reason: form.reason.trim(),
          ...(effectiveIso ? { effectiveDate: effectiveIso } : {}),
        },
        tenant ?? undefined,
      );
    },
    { successMessage: t("opened"), onSuccess: onDone },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={t("dialogTitle")}
      description={t("dialogHelp")}
      missing={missing}
      blocked={inTheFuture}
      reason={inTheFuture ? t("effectiveDateFuture") : undefined}
      submitting={submitting}
      onSubmit={() => {}}
      actions={[{ label: t("openNew"), onClick: () => submit() }]}
    >
      <Field label={t("reason")} htmlFor="patient-vial-reason" required>
        <Textarea
          id="patient-vial-reason"
          rows={2}
          value={form.reason}
          onChange={(e) => update({ reason: e.target.value })}
        />
      </Field>
      <Field label={t("effectiveDate")} htmlFor="patient-vial-effective" hint={t("effectiveDateHint")}>
        <Input
          id="patient-vial-effective"
          type="datetime-local"
          value={form.effectiveDate}
          aria-invalid={inTheFuture || undefined}
          onChange={(e) => update({ effectiveDate: e.target.value })}
        />
      </Field>
    </FormDialog>
  );
}
