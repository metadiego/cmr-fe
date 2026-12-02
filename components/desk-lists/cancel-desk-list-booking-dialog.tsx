"use client";

import { useTranslations } from "next-intl";

import { Field } from "@/components/kit/field";
import { FormDialog } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { Textarea } from "@/components/ui/textarea";
import { cancelDeskListBooking } from "@/lib/api/desk-lists";

// Cancelar una cita de lista (cmr-be #805) — mismo molde que CancelAppointmentDialog, pero el motivo
// es OPCIONAL aquí (handoff: "con motivo opcional"), así que `missing` queda vacío a propósito.
// Only `id` and the patient's name are used, so this takes the smallest shape that has them — callers
// range from a full `DeskListBooking` (the bookings sheet) to just a `bookingId` (the compact row).
export function CancelDeskListBookingDialog({
  booking,
  center,
  label,
  open,
  onClose,
  onCancelled,
}: {
  booking: { id: string; patient: { name: string } | null };
  center: string | undefined;
  /** The list's own label (e.g. "farmacia"), for the title/description. */
  label: string;
  open: boolean;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const t = useTranslations("deskLists");
  const [f, set] = useDialogForm(() => ({ reason: "" }), open, booking.id);
  const fieldId = `dlb-cancel-reason-${booking.id}`;
  const { submitting, submit } = useSubmit(
    () => (center ? cancelDeskListBooking(booking.id, f.reason.trim() || undefined, center) : Promise.reject(new Error("no center"))),
    {
      successMessage: t("cancelled"),
      onSuccess: () => {
        onClose();
        onCancelled();
      },
    },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={t("cancelBookingTitle", { label })}
      description={t("cancelBookingDescription", { name: booking.patient?.name ?? "" })}
      onSubmit={() => {}}
      actions={[{ label: t("bookingsCancel"), variant: "destructive", onClick: () => submit() }]}
      submitting={submitting}
      missing={[]}
    >
      <Field label={t("cancelReason")} htmlFor={fieldId}>
        <Textarea id={fieldId} value={f.reason} onChange={(e) => set({ reason: e.target.value })} rows={2} />
      </Field>
    </FormDialog>
  );
}
