"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { addKitComponent, type ItemOpcional } from "@/lib/api/facturas";
import { kitComponentInvalid, kitComponentMissing } from "@/lib/facturacion/kit-component-missing";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";

// «Agregar componente (sin cambiar el monto)» on a kit line of an ISSUED invoice (BE #574): an optional
// left out by mistake (the shoulder protocol's infiltration on 001229) is added without reopening the
// invoice, which would cancel the day's sessions. Opened from the line's «Sin X» chip (KitOptionalChips),
// which already holds the optionals not yet included and preselects the one clicked. The 428 shield is
// answered by the shared confirm dialog.
export function AddKitComponentDialog({
  invoiceId,
  itemId,
  centerId,
  options,
  initialPick,
  open,
  onOpenChange,
  onDone,
}: {
  invoiceId: string;
  itemId: string;
  centerId?: string;
  options: ItemOpcional[];
  initialPick: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslations("facturacion.kit");
  const [form, setForm] = useDialogForm(() => ({ picked: initialPick, reason: "" }), open, initialPick);

  const labels = { component: t("component"), reason: t("reason") } as const;
  const missing = kitComponentMissing({ componentId: form.picked, reason: form.reason }).map((f) => labels[f]);
  const problem = kitComponentInvalid({ reason: form.reason });

  // toastError (inside useSubmit) stays quiet when the person declined the 428 confirmation.
  const { submitting, submit } = useSubmit(
    () => addKitComponent(invoiceId, itemId, { componenteId: form.picked, reason: form.reason.trim() }, centerId),
    {
      successMessage: t("componentAdded"),
      onSuccess: () => {
        onOpenChange(false);
        onDone();
      },
    },
  );

  return (
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title={t("addComponentIssued")}
        description={t("addComponentIssuedHint")}
        onSubmit={() => submit()}
        submitLabel={t("addComponentConfirm")}
        submitting={submitting}
        missing={missing}
        reason={problem ? t(problem) : null}
        // A reason under 3 characters kept the button disabled before too.
        blocked={problem != null}
      >
        <Field label={t("component")} required>
          <div role="radiogroup" aria-label={t("component")} className="space-y-1.5">
            {options.map((o) => (
              <label
                key={o.componentId}
                className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
              >
                <input
                  type="radio"
                  name="kit-component"
                  value={o.componentId}
                  checked={form.picked === o.componentId}
                  onChange={() => setForm({ picked: o.componentId })}
                />
                <span className="flex-1">{o.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">×{o.quantity}</span>
              </label>
            ))}
          </div>
        </Field>
        <Field label={t("reason")} htmlFor="kit-component-reason" required>
          <Textarea
            id="kit-component-reason"
            value={form.reason}
            onChange={(e) => setForm({ reason: e.target.value })}
            maxLength={500}
            rows={3}
            placeholder={t("reasonPlaceholder")}
            aria-invalid={problem != null}
          />
        </Field>
      </FormDialog>
  );
}
