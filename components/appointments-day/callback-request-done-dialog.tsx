"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { closeCallbackRequest, type CallbackRequest } from "@/lib/api/callback-requests";
import { ApiError } from "@/lib/api/types";
import { useSubmit } from "@/components/kit/use-submit";
import { FormDialog } from "@/components/kit/form-dialog";
import { Field } from "@/components/kit/field";
import { Textarea } from "@/components/ui/textarea";

export function CallbackRequestDoneDialog({
  item,
  onClose,
  onChanged,
  initialNote = "",
}: {
  item: Pick<CallbackRequest, "id">;
  onClose: () => void;
  onChanged: () => void;
  /** Prefilled note, e.g. «Cita dada» right after booking the caller. */
  initialNote?: string;
}) {
  const t = useTranslations("callbackRequests");
  const [note, setNote] = React.useState(initialNote);

  const { submitting, submit } = useSubmit(() => closeCallbackRequest(item.id, note.trim() || null), {
    successMessage: t("toast.closed"),
    onSuccess: () => {
      onClose();
      onChanged();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(t("toast.alreadyClosed"));
        onClose();
        onChanged();
        return true;
      }
      return false;
    },
  });

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={t("done.title")}
      onSubmit={() => submit()}
      submitLabel={t("done.submit")}
      submitting={submitting}
    >
      <Field label={t("done.note")} htmlFor="cb-done-note">
        <Textarea
          id="cb-done-note"
          rows={3}
          value={note}
          placeholder={t("done.notePlaceholder")}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
    </FormDialog>
  );
}
