"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { CalendarCheckIn01Icon, Cancel01Icon, PencilEdit01Icon, PrinterIcon } from "@hugeicons/core-free-icons";

import { CancelAppointmentDialog } from "@/components/appointments-booking/cancel-appointment-dialog";
import { useDayLabel } from "@/components/appointments-booking/series-rows";
import { useBookingResult } from "@/components/appointments-booking/booking-result-provider";
import type { PatientAppointments } from "@/hooks/use-patient-appointments";
import { groupByDate, type PatientAppointment } from "@/lib/agenda/booking/patient-appointments";
import { labelText } from "@/lib/lifecycle/stage-labels";
import { cancelDayRow } from "@/lib/api/appointments-day";
import { apiErrorLabel } from "@/lib/api/errors";
import { BOOKED_ROW_PERMISSIONS, canCancelBooked, canMoveBooked, type HeldCenters } from "@/lib/agenda/booking/booked-move";
import { centersWhere } from "@/hooks/use-can-in-center";
import { useResource } from "@/hooks/use-resource";
import { nowTimePR, todayPR } from "@/lib/format/fecha";
import { formatTime12 } from "@/lib/format/time12";
import { BookedRowMover } from "@/components/patient-desk/booked-row-mover";
import { BookedRowInfo } from "@/components/patient-desk/booked-row-info";
import { EditBookingDialog } from "@/components/frontdesk/edit-booking-dialog";
import { upcomingBookingResult, printCenterId, resultCenter, type BookingResult } from "@/lib/agenda/booking/booking-result";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const EDIT_BOOKING_PERMISSION = "frontdesk.sessions.edit_booking";

// «Ya agendadas» in the patient desk's therapy form: the patient's upcoming appointments (therapies and
// medical, the Citas rail's own list via usePatientAppointments), read-only, so a new visit is not put on
// top of one already booked. Grouped by day (owner, 29-dic-2026): the date once, its appointments under it
// by hour. A day the form is booking is highlighted. A row that can still be
// moved (not started, not past, permission in ITS center) carries its hour as a one-click mover
// (owner 1-dec-2026, docs/specs/cambiar-fecha-desde-ya-agendadas.md), and one whose patient has not arrived
// an ✕ that cancels that appointment alone, with its reason (owner, 29-dic-2026).

export function PatientBookedList({
  data,
  nameOf,
  visitDates,
  center,
  patient,
  centerInfo,
  centers,
  onCancelled,
}: {
  data: Pick<PatientAppointments, "upcoming" | "loading" | "failed" | "reload">;
  nameOf: (a: PatientAppointment) => string;
  /** The dates the form is booking: their appointments are marked. */
  visitDates: ReadonlySet<string>;
  /** The form's center: a row with no center of its own is moved there. */
  center?: string;
  /** «Imprimir citas» (handoff reimprimir-citas-agendadas): who the reopened sheet is for. */
  patient: BookingResult["patient"];
  /** The sheet's header; absent while the center catalogue is still loading. */
  centerInfo?: BookingResult["center"];
  /** Every center the screen knows: a reprint's letterhead is the center its appointments belong to. */
  centers?: ReadonlyArray<NonNullable<Parameters<typeof resultCenter>[0]>>;
  /** An appointment was cancelled: its session is free again and the desk behind has one row less. */
  onCancelled: () => void;
}) {
  const t = useTranslations("therapyBooking");
  const tPatient = useTranslations("appointmentsBooking.patient");
  const tToasts = useTranslations("appointmentsBooking.toasts");
  const tRoot = useTranslations();
  const dayLabel = useDayLabel();
  const format = useFormatter();
  const hourOf = (a: PatientAppointment) => (a.time ? formatTime12(format, a.time) : t("noTime"));
  const { show: showResult } = useBookingResult();
  const printUpcoming = () =>
    showResult(
      upcomingBookingResult({
        patient,
        center: resultCenter(centers?.find((c) => c.id === printCenterId(data.upcoming, centerInfo?.id ?? center)) ?? centerInfo),
        appointments: data.upcoming.map((a) => ({
          date: a.date,
          time: a.time,
          kind: a.kind,
          typeName: nameOf(a),
          doctor: a.withLabel,
          id: a.id,
        })),
      }),
    );
  const permissions = [...BOOKED_ROW_PERMISSIONS, EDIT_BOOKING_PERMISSION] as const;
  const held = useResource<HeldCenters>(
    () =>
      Promise.all(permissions.map((p) => centersWhere(p))).then((lists) =>
        Object.fromEntries(permissions.map((p, i) => [p, lists[i]?.map((c) => c.id) ?? null])),
      ),
    [],
  );
  const heldCenters = held.state.kind === "ok" ? held.state.data : {};
  const todayIso = todayPR();
  const nowTime = nowTimePR();
  // Corregir cita (handoff corregir-cita-agendada, #838): only a live frontdesk session (not a medical
  // appointment, not yet attended — the dialog itself re-checks "closed"), with the permission in ITS
  // center (same pattern as canMoveBooked). No repair hand-off offered from here: this list has no
  // existing repair entry point to point to (that lives in the pending-rows menu).
  const canCorregir = (a: PatientAppointment): boolean => {
    if (a.kind !== "service" || !a.isLive) return false;
    const centerId = a.centerId ?? center;
    return !!centerId && !!heldCenters[EDIT_BOOKING_PERMISSION]?.includes(centerId);
  };
  const [editing, setEditing] = React.useState<{ sessionId: string; centerId?: string | null } | null>(null);
  const [cancelling, setCancelling] = React.useState<PatientAppointment | null>(null);
  const cancel = async (a: PatientAppointment, reason: string) => {
    try {
      await cancelDayRow({ id: a.id, kind: a.kind, centerId: (a.centerId ?? center)! }, reason);
    } catch (err) {
      toast.error(tToasts("cancelFailed", { message: apiErrorLabel(err) })); // stays open: the reason is kept
      return;
    }
    toast.success(tToasts("cancelled"));
    setCancelling(null);
    data.reload();
    onCancelled();
  };

  // Nothing booked: nothing to show (owner, 24-dic-2026). A list that failed to load still says so.
  if (data.upcoming.length === 0 && data.failed.length === 0 && !editing && !cancelling) return null;

  return (
    <section className="flex flex-col gap-3 rounded-xl bg-muted/40 p-4 dark:bg-muted/20" aria-label={t("bookedTitle")}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <HugeiconsIcon icon={CalendarCheckIn01Icon} className="size-[18px] text-success-foreground" />
          {t("bookedTitle")}
          {data.upcoming.length > 0 && (
            <span className="rounded-full bg-success px-2 py-0.5 text-xs font-medium text-success-foreground tabular-nums">
              {data.upcoming.length}
            </span>
          )}
        </h3>
        {data.upcoming.length > 0 && (
          <Button type="button" size="xs" variant="outline" onClick={printUpcoming}>
            <HugeiconsIcon icon={PrinterIcon} className="size-3.5" />
            {t("printAppointments")}
          </Button>
        )}
      </div>
      {data.failed.map((k) => (
        <p key={k} className="text-xs text-destructive">
          {tPatient(k === "medical" ? "loadFailedMedical" : "loadFailedService")}
        </p>
      ))}
      {data.upcoming.length > 0 && (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border bg-card text-xs tabular-nums">
          {groupByDate(data.upcoming).map((day) => {
            const clash = visitDates.has(day.date);
            return (
              <li key={day.date}>
                {/* Stays on top while its day scrolls: the card colour behind keeps the tint opaque. */}
                <div className="sticky top-0 z-10 bg-card">
                  <p
                    className={cn(
                      "flex items-baseline justify-between gap-3 px-3 py-1.5",
                      clash ? "bg-warning/40 text-warning-foreground" : "bg-muted/60",
                    )}
                  >
                    <span className="font-semibold first-letter:uppercase">{dayLabel(day.date)}</span>
                    {clash && <span>{t("sameDateAsVisit")}</span>}
                  </p>
                </div>
                <ul className="py-1">
                  {day.items.map((a) => {
                    const status = labelText(tRoot, a.kind === "medical" ? "medical" : "therapy", a.stageLabel, a.status);
                    return (
                      <li
                        key={a.id}
                        // The first column fits the longest hour with its calendar icon («10:00 a. m.»).
                        className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto_auto] items-center gap-x-3 px-3 py-1"
                      >
                        {canMoveBooked(a, heldCenters, center, todayIso, nowTime) ? (
                          <BookedRowMover
                            appointment={a}
                            label={hourOf(a)}
                            center={center}
                            todayIso={todayIso}
                            onMoved={data.reload}
                          />
                        ) : (
                          <span className="font-medium">{hourOf(a)}</span>
                        )}
                        <span className="min-w-0">{nameOf(a)}</span>
                        <span className="shrink-0 text-muted-foreground">{status}</span>
                        <span className="flex shrink-0 items-center">
                          {canCorregir(a) && (
                            <button
                              type="button"
                              title={tRoot("frontdesk.corregir")}
                              aria-label={tRoot("frontdesk.corregir")}
                              onClick={() => setEditing({ sessionId: a.id, centerId: a.centerId ?? center })}
                              className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <HugeiconsIcon icon={PencilEdit01Icon} className="size-4" />
                            </button>
                          )}
                          <BookedRowInfo appointment={a} center={center} />
                          {canCancelBooked(a, heldCenters, center, todayIso, nowTime) && (
                            <button
                              type="button"
                              title={tPatient("cancelTitle")}
                              aria-label={`${tPatient("cancelTitle")}: ${nameOf(a)}, ${dayLabel(day.date)}, ${hourOf(a)}`}
                              onClick={() => setCancelling(a)}
                              className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <HugeiconsIcon icon={Cancel01Icon} className="size-4" />
                            </button>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      {cancelling && (
        <CancelAppointmentDialog
          open
          appointmentId={cancelling.id}
          description={`${nameOf(cancelling)} · ${dayLabel(cancelling.date)} · ${hourOf(cancelling)}`}
          onKeep={() => setCancelling(null)}
          onCancel={(reason) => cancel(cancelling, reason)}
        />
      )}
      <EditBookingDialog
        sessionId={editing?.sessionId ?? null}
        centerId={editing?.centerId}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        onSaved={data.reload}
      />
    </section>
  );
}
