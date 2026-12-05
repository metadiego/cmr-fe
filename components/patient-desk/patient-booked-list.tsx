"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { PencilEdit01Icon, PrinterIcon } from "@hugeicons/core-free-icons";

import { useAppointmentLabel } from "@/components/appointments-booking/patient-rail";
import { useBookingResult } from "@/components/appointments-booking/booking-result-provider";
import { SendScheduleSmsButton } from "@/components/appointments-booking/send-schedule-sms-button";
import type { PatientAppointments } from "@/hooks/use-patient-appointments";
import type { PatientAppointment } from "@/lib/agenda/booking/patient-appointments";
import { labelText } from "@/lib/lifecycle/stage-labels";
import { canMoveBooked, MOVE_PERMISSIONS, type HeldCenters } from "@/lib/agenda/booking/booked-move";
import { centersWhere } from "@/hooks/use-can-in-center";
import { useResource } from "@/hooks/use-resource";
import { nowTimePR, todayPR } from "@/lib/format/fecha";
import { BookedRowMover } from "@/components/patient-desk/booked-row-mover";
import { BookedRowInfo } from "@/components/patient-desk/booked-row-info";
import { EditBookingDialog } from "@/components/frontdesk/edit-booking-dialog";
import { upcomingBookingResult, printCenterId, resultCenter, type BookingResult } from "@/lib/agenda/booking/booking-result";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const EDIT_BOOKING_PERMISSION = "frontdesk.sessions.edit_booking";

// «Ya agendadas» in the patient desk's therapy form: the patient's upcoming appointments (therapies and
// medical, the Citas rail's own list via usePatientAppointments), read-only, so a new visit is not put on
// top of one already booked. Those on a date the form is booking are highlighted. A row that can still be
// moved (not started, not past, permission in ITS center) carries its date as a one-click mover
// (owner 1-dec-2026, docs/specs/cambiar-fecha-desde-ya-agendadas.md).

export function PatientBookedList({
  data,
  nameOf,
  visitDates,
  center,
  patient,
  centerInfo,
  centers,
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
}) {
  const t = useTranslations("therapyBooking");
  const tPatient = useTranslations("appointmentsBooking.patient");
  const tRoot = useTranslations();
  const label = useAppointmentLabel();
  const { show: showResult } = useBookingResult();
  const upcomingResult = () =>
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
    });
  const printUpcoming = () => showResult(upcomingResult());
  const permissions = [...MOVE_PERMISSIONS, EDIT_BOOKING_PERMISSION] as const;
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

  return (
    <section className="flex flex-col gap-2" aria-label={t("bookedTitle")}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">
          {t("bookedTitle")}
          {data.upcoming.length > 0 && <span className="tabular-nums"> · {data.upcoming.length}</span>}
        </h3>
        {data.upcoming.length > 0 && (
          <div className="flex items-center gap-1">
            <Button type="button" size="xs" variant="ghost" onClick={printUpcoming}>
              <HugeiconsIcon icon={PrinterIcon} className="size-3.5" />
              {t("printAppointments")}
            </Button>
            <SendScheduleSmsButton
              result={upcomingResult()}
              centerId={centerInfo?.id ?? center}
              size="xs"
              variant="ghost"
            />
          </div>
        )}
      </div>
      {data.failed.map((k) => (
        <p key={k} className="text-xs text-destructive">
          {tPatient(k === "medical" ? "loadFailedMedical" : "loadFailedService")}
        </p>
      ))}
      {data.upcoming.length > 0 ? (
        <ul className="max-h-44 overflow-y-auto rounded-lg border text-xs tabular-nums">
          {data.upcoming.map((a) => {
            const clash = visitDates.has(a.date.slice(0, 10));
            const status = labelText(tRoot, a.kind === "medical" ? "medical" : "therapy", a.stageLabel, a.status);
            return (
              <li
                key={a.id}
                className={cn(
                  "grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto_auto] items-center gap-x-3 border-b px-3 py-1.5 last:border-b-0",
                  clash && "bg-warning/40 text-warning-foreground",
                )}
              >
                {canMoveBooked(a, heldCenters, center, todayIso, nowTime) ? (
                  <BookedRowMover
                    appointment={a}
                    label={label(a.date, a.time)}
                    center={center}
                    todayIso={todayIso}
                    onMoved={data.reload}
                  />
                ) : (
                  <span className="truncate font-medium first-letter:uppercase">{label(a.date, a.time)}</span>
                )}
                <span className="truncate">{nameOf(a)}</span>
                <span className={cn("shrink-0", !clash && "text-muted-foreground")}>
                  {clash ? t("sameDateAsVisit") : status}
                </span>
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
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{data.loading ? tRoot("common.loading") : tPatient("noUpcoming")}</p>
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
