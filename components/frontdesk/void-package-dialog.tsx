"use client";

import { useTranslations } from "next-intl";

import { voidPackage, type PaqueteDisponibilidad } from "@/lib/api/frontdesk";
import { VOID_REASON_MIN, voidReason } from "@/lib/frontdesk/void-package";
import { missingFields } from "@/lib/forms/missing";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";

/**
 * «Anular paquete»: removes an unused package from the patient's availability, with a mandatory reason.
 * Irreversible, so only the button fires it (rule 8). The BE answers 400 with its own reason (already used,
 * no longer active) and the error toast shows it as is. Handoff anular-paquete (cmr-be #952).
 */
export function VoidPackageDialog({
  paquete,
  centro,
  onClose,
  onDone,
}: {
  paquete: PaqueteDisponibilidad | null; // null = closed
  centro?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("frontdesk.voidPackage");
  const [form, setForm] = useDialogForm(() => ({ reason: "" }), paquete != null, paquete?.id ?? null);
  const reason = voidReason(form.reason);
  const missing = missingFields([[t("reason"), form.reason.trim() !== ""]]);
  const { submitting, submit } = useSubmit(
    async () => {
      if (!paquete?.id || !reason) throw new Error(t("reasonShort", { n: VOID_REASON_MIN }));
      await voidPackage(paquete.id, reason, centro);
    },
    {
      successMessage: t("done"),
      onSuccess: () => {
        onClose();
        onDone();
      },
    },
  );

  return (
    <FormDialog
      open={paquete != null}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={t("title")}
      description={t("confirm")}
      onSubmit={() => {}}
      actions={[{ label: t("submit"), variant: "destructive", onClick: () => submit(), busy: submitting }]}
      submitting={submitting}
      missing={missing}
      reason={form.reason.trim() !== "" && !reason ? t("reasonShort", { n: VOID_REASON_MIN }) : null}
    >
      {paquete && (
        <>
          <div className="rounded-lg border bg-card px-3 py-2 text-sm font-medium">
            {paquete.productoNombre ?? paquete.sku ?? "—"}
          </div>
          <Field label={t("reason")} htmlFor="void-package-reason" required>
            <Textarea
              id="void-package-reason"
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ reason: e.target.value })}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
