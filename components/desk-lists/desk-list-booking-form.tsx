"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { FormSheet } from "@/components/kit/form-sheet";
import { Field } from "@/components/kit/field";
import { useSubmit } from "@/components/kit/use-submit";
import { PatientPickerWithCreate } from "@/components/citas/patient-picker-with-create";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Textarea } from "@/components/ui/textarea";
import { missingFields } from "@/lib/forms/missing";
import { todayPR } from "@/lib/format/fecha";
import { patientName } from "@/lib/pacientes/display-name";
import { bookDeskList, type DeskListBookableItem } from "@/lib/api/desk-lists";
import type { Paciente } from "@/lib/api/pacientes";

// «Citar farmacia» (cmr-be #805, handoff .personal/handoff-citas-de-farmacia.md): a desk-list
// booking is its own appointment kind — never mixed with médicos/servicios — for a patient who only
// comes to buy. Generic over `list` (bookingLabelKey/icon are data, never hardcoded to "farmacia"),
// so the same form serves whatever other list the catalog makes bookable later.
export function DeskListBookingForm({
  list,
  patient: givenPatient,
  center,
  defaultDate,
  onClose,
  onBooked,
}: {
  list: DeskListBookableItem;
  /** The desk's patient; absent = picked here. */
  patient?: { id: string; name: string };
  center: string | undefined;
  defaultDate: string;
  onClose: () => void;
  onBooked: () => void;
}) {
  const t = useTranslations();
  const tSeries = useTranslations("appointmentsBooking.series");
  const [picked, setPicked] = React.useState<Paciente | null>(null);
  const patient = givenPatient ?? (picked ? { id: picked.id, name: patientName(picked) } : null);
  const [day, setDay] = React.useState(defaultDate);
  const [time, setTime] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const label = t.has(list.bookingLabelKey) ? t(list.bookingLabelKey) : list.slug;

  const missing = missingFields([
    [tSeries("patient"), !!patient],
    [t("deskLists.bookingDay"), !!day],
  ]);

  // No onError: useSubmit's own generic toastError already reads the BE's labelKey (deskLists.pastDay
  // / .notBookable / .alreadyBooked), once those keys exist in the catalog (they do, added with this
  // feature).
  const { submitting, submit } = useSubmit(
    async () => {
      if (!patient || !center) throw new Error("missing");
      return bookDeskList(list.slug, { patientId: patient.id, day, time: time || undefined, notes: notes.trim() || undefined }, center);
    },
    { successMessage: t("deskLists.booked", { label }), onSuccess: onBooked },
  );

  return (
    <FormSheet
      open
      onOpenChange={(v) => !v && onClose()}
      size="sm"
      title={label}
      description={givenPatient?.name}
      missing={missing}
      submitting={submitting}
      onSubmit={() => submit()}
    >
      {!givenPatient && (
        <Field label={tSeries("patient")} htmlFor="dlb-patient" required>
          <PatientPickerWithCreate id="dlb-patient" value={picked} onChange={setPicked} defaultCentro={center} />
        </Field>
      )}
      <Field label={t("deskLists.bookingDay")} htmlFor="dlb-day" required>
        <DatePicker id="dlb-day" value={day} onChange={setDay} min={todayPR()} />
      </Field>
      <Field label={t("deskLists.bookingTime")} htmlFor="dlb-time" hint={t("deskLists.bookingTimeHint")}>
        <TimePicker id="dlb-time" value={time} onChange={setTime} clearable />
      </Field>
      <Field label={t("deskLists.bookingNotes")} htmlFor="dlb-notes">
        <Textarea id="dlb-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </Field>
    </FormSheet>
  );
}
