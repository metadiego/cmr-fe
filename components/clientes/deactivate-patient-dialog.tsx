"use client";

import { useTranslations } from "next-intl";

import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { deletePaciente } from "@/lib/api/pacientes";
import { leavesRecord, type DeactivateReason } from "@/lib/pacientes/deactivate-reason";
import { cn } from "@/lib/utils";

// «Desactivar» asks why (cmr-be #905): «Fallecido» keeps the record visible and marks it deceased (nobody
// books, calls or writes to them again); «Otro motivo» is the plain deactivation. Only the button fires it.
export function DeactivatePatientDialog({
  open,
  onOpenChange,
  patientId,
  name,
  centerId,
  onDeceased,
  onDeactivated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: string;
  name: string;
  centerId?: string;
  onDeceased: () => void;
  onDeactivated: () => void;
}) {
  const t = useTranslations("patients");
  const [form, setForm] = useDialogForm<{ reason: DeactivateReason | null }>(() => ({ reason: null }), open, patientId);
  const reason = form.reason;

  const { submitting, submit } = useSubmit(
    async () => {
      if (!reason) throw new Error(t("deactivateReason.label"));
      await deletePaciente(patientId, centerId, reason);
      return reason;
    },
    {
      successMessage: reason === "deceased" ? t("markedDeceased") : t("deactivated"),
      onSuccess: (r) => {
        onOpenChange(false);
        if (leavesRecord(r)) onDeactivated();
        else onDeceased();
      },
    },
  );

  const options: DeactivateReason[] = ["deceased", "other"];
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={t("confirmDeactivateTitle")}
      description={
        reason === "deceased" ? t("deactivateReason.deceasedBody") : t("confirmDeactivateBody", { name })
      }
      missing={reason ? [] : [t("deactivateReason.label")]}
      submitting={submitting}
      onSubmit={() => {}}
      actions={[
        {
          label: reason === "deceased" ? t("markDeceased") : t("deactivate"),
          onClick: () => submit(),
        },
      ]}
      cancelLabel={t("cancel")}
    >
      <Field label={t("deactivateReason.label")} required>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("deactivateReason.label")}>
          {options.map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={reason === o}
              onClick={() => setForm({ reason: o })}
              className={cn(
                "h-9 rounded-md border px-3 text-sm",
                reason === o ? "border-primary bg-primary text-primary-foreground" : "bg-card shadow-xs hover:bg-muted",
              )}
            >
              {t(`deactivateReason.${o}`)}
            </button>
          ))}
        </div>
      </Field>
    </FormDialog>
  );
}
