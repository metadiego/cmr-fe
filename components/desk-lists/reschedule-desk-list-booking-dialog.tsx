"use client";

import { useTranslations } from "next-intl";

import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Field } from "@/components/kit/field";
import { FormDialog } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";
import { missingFields } from "@/lib/forms/missing";
import { rescheduleDeskListBooking, type DeskListBooking } from "@/lib/api/desk-lists";

// Reagendar una cita de lista (cmr-be #805) — mismo patrón que MoveSessionDialog (appointments-day),
// solo que PATCH /desk-lists/bookings/:id en vez de mover una sesión.
export function RescheduleDeskListBookingDialog({
  booking,
  center,
  open,
  onClose,
  onRescheduled,
}: {
  booking: DeskListBooking;
  center: string | undefined;
  open: boolean;
  onClose: () => void;
  onRescheduled: () => void;
}) {
  const t = useTranslations("deskLists");
  const [f, set] = useDialogForm(() => ({ day: booking.day, time: booking.time ?? "" }), open, booking.id);
  const dayId = `dlb-reschedule-day-${booking.id}`;
  const timeId = `dlb-reschedule-time-${booking.id}`;
  const missing = missingFields([[t("bookingDay"), f.day !== ""]]);
  const { submitting, submit } = useSubmit(
    () => (center ? rescheduleDeskListBooking(booking.id, { day: f.day, time: f.time || undefined }, center) : Promise.reject(new Error("no center"))),
    {
      successMessage: t("rescheduled"),
      onSuccess: () => {
        onClose();
        onRescheduled();
      },
    },
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={t("bookingsReschedule")}
      description={booking.patient?.name}
      onSubmit={() => {}}
      actions={[{ label: t("bookingsReschedule"), onClick: () => submit() }]}
      submitting={submitting}
      missing={missing}
    >
      <Field label={t("bookingDay")} htmlFor={dayId} required>
        <DatePicker id={dayId} value={f.day} onChange={(d) => set({ day: d })} />
      </Field>
      <Field label={t("bookingTime")} htmlFor={timeId} hint={t("bookingTimeHint")}>
        <TimePicker id={timeId} value={f.time} onChange={(v) => set({ time: v })} clearable />
      </Field>
    </FormDialog>
  );
}
