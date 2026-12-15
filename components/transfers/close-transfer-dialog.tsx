"use client"

import { useTranslations } from "next-intl"

import { FormDialog } from "@/components/kit/form-dialog"
import { Field } from "@/components/kit/field"
import { useDialogForm } from "@/components/kit/use-dialog-form"
import { useSubmit } from "@/components/kit/use-submit"
import { Textarea } from "@/components/ui/textarea"
import { missingFields } from "@/lib/forms/missing"
import { closeReasonMissing } from "@/lib/transfers/incoming"

// Reject (destination) or cancel (source) a pending transfer between centers: the reason is required
// (cmr-be #813). Outward and irreversible, so only the button fires it, never Enter. A failed call keeps
// the dialog open with what was typed.
export function CloseTransferDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  recordKey,
  onConfirm,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  recordKey: string | null
  onConfirm: (reason: string) => Promise<unknown>
  onDone: () => void
}) {
  const t = useTranslations("transfers.incoming")
  const [form, update] = useDialogForm(() => ({ reason: "" }), open, recordKey)
  const missing = missingFields([
    [t("reason"), !closeReasonMissing(form.reason)],
  ])
  const { submitting, submit } = useSubmit(
    () => onConfirm(form.reason.trim()),
    {
      onSuccess: () => {
        onOpenChange(false)
        onDone()
      },
    }
  )
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={title}
      description={description}
      onSubmit={() => {}}
      actions={[
        {
          label: confirmLabel,
          variant: "destructive",
          onClick: () => submit(),
        },
      ]}
      submitting={submitting}
      missing={missing}
    >
      <Field label={t("reason")} htmlFor="close-transfer-reason" required>
        <Textarea
          id="close-transfer-reason"
          rows={3}
          value={form.reason}
          onChange={(e) => update({ reason: e.target.value })}
          placeholder={t("reasonPlaceholder")}
        />
      </Field>
    </FormDialog>
  )
}
