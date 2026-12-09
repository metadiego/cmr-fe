"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreHorizontalIcon, PrinterIcon } from "@hugeicons/core-free-icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CancelAppointmentDialog } from "@/components/appointments-booking/cancel-appointment-dialog";
import { CitaModal } from "@/components/agenda/cita-modal";
import { formatTime12 } from "@/lib/format/time12";
import { useCan } from "@/hooks/use-can";
import { useResource } from "@/hooks/use-resource";
import { useBookingResult } from "@/components/appointments-booking/booking-result-provider";
import { SendScheduleSmsButton } from "@/components/appointments-booking/send-schedule-sms-button";
import type { PatientAppointments } from "@/hooks/use-patient-appointments";
import { railActions, type PatientAppointment, type RailActions } from "@/lib/agenda/booking/patient-appointments";
import type { BookingKind } from "@/lib/agenda/booking/url-state";
import { labelText } from "@/lib/lifecycle/stage-labels";
import { upcomingBookingResult, printCenterId, resultPatient, resultCenter, type BookingResult } from "@/lib/agenda/booking/booking-result";
import { cancelarCita, type Cita, type TipoCita } from "@/lib/api/citas";
import { cancelarSesion } from "@/lib/api/frontdesk";
import { apiErrorLabel } from "@/lib/api/errors";
import { listStaffByFunction, type Personal } from "@/lib/api/personal";
import type { Paciente } from "@/lib/api/pacientes";
import { nowTimePR, parseDayUTC, todayPR } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";

// The patient rail under the PatientCard: the patient's Upcoming appointments (both kinds, by date then
// time) with Move / Edit / Cancel, and the last 5 Past ones (greyed, no actions). Spec "Patient rail".
// - Move hands the appointment to the screen, which points the calendar at it; the card turns blue
//   with "Moving: pick the new day and time" and a Stop button. The commit happens in the day panel.
// - Edit (medical only) opens the shared CitaModal in edit mode.
// - Cancel opens an inline box with a required free-text reason; the call runs here, in the
//   appointment's own center (X-Tenant-ID), falling back to the screen's center.
// Actions the user lacks are hidden (railActions in lib/agenda/booking/patient-appointments.ts): the BE
// guard's door permission comes from the verb (POST → .create) and the handler checks .update, so
// medical move/cancel need citas.create + citas.update, edit citas.update; service cancel needs
// frontdesk.create + frontdesk.update, service move (PATCH …/agenda) frontdesk.update. Today's
// appointments whose time already passed stay in Upcoming without actions.

export type TypeLookup = (kind: BookingKind, typeId: string) => { name: string; color: string | null } | undefined;

/** "Thu, Nov 5 · 8:00 AM" — the label of an appointment's day and time (move box, toasts). */
export function useAppointmentLabel(): (date: string, time: string | null) => string {
  const format = useFormatter();
  return (date, time) => {
    const d = parseDayUTC(date);
    const day = d ? format.dateTime(d, "dayWeekdayShort") : date;
    return time ? `${day} · ${formatTime12(format, time)}` : day;
  };
}

export function PatientRail({
  center,
  data,
  typeLookup,
  movingId,
  onMove,
  onStopMove,
  onEdit,
  onCancelled,
  patient,
  centerInfo,
  centers,
}: {
  center: string | undefined;
  data: Pick<PatientAppointments, "upcoming" | "past" | "loading" | "failed">;
  typeLookup: TypeLookup;
  movingId: string | null;
  onMove: (a: PatientAppointment) => void;
  onStopMove: () => void;
  onEdit: (a: PatientAppointment) => void;
  onCancelled: (a: PatientAppointment) => void;
  /** «Imprimir citas» (handoff reimprimir-citas-agendadas): absent while the patient is still loading. */
  patient?: Paciente | null;
  centerInfo?: BookingResult["center"];
  /** Every center the screen knows: a reprint's letterhead is the center its appointments belong to. */
  centers?: ReadonlyArray<NonNullable<Parameters<typeof resultCenter>[0]>>;
}) {
  const t = useTranslations("appointmentsBooking.patient");
  const tb = useTranslations("appointmentsBooking");
  const { can } = useCan();
  const todayIso = todayPR();
  const nowTime = nowTimePR();
  const [cancelling, setCancelling] = React.useState<string | null>(null);
  const { show: showResult } = useBookingResult();
  const upcomingResult = () =>
    patient
      ? upcomingBookingResult({
          patient: resultPatient(patient),
          center: resultCenter(centers?.find((c) => c.id === printCenterId(data.upcoming, centerInfo?.id ?? center)) ?? centerInfo),
          appointments: data.upcoming.map((a) => ({
            date: a.date,
            time: a.time,
            kind: a.kind,
            typeName: typeLookup(a.kind, a.typeId)?.name ?? t(a.kind === "medical" ? "kindMedical" : "kindService"),
            doctor: a.withLabel,
            id: a.id,
          })),
        })
      : null;
  const printUpcoming = () => {
    const result = upcomingResult();
    if (result) showResult(result);
  };

  const card = (a: PatientAppointment, past: boolean) => (
    <AppointmentCard
      key={a.id}
      a={a}
      past={past}
      type={typeLookup(a.kind, a.typeId)}
      moving={movingId === a.id}
      actions={railActions(a, { past, can, todayIso, nowTime })}
      cancelling={cancelling === a.id}
      onMove={() => {
        setCancelling(null);
        onMove(a);
      }}
      onStopMove={onStopMove}
      onEdit={() => onEdit(a)}
      onAskCancel={() => setCancelling(a.id)}
      onKeep={() => setCancelling(null)}
      onCancel={async (reason) => {
        const tenant = a.centerId ?? center;
        try {
          if (a.kind === "medical") await cancelarCita(a.id, reason, tenant);
          else await cancelarSesion(a.id, reason, tenant);
          toast.success(tb("toasts.cancelled"));
          setCancelling(null);
          onCancelled(a);
        } catch (err) {
          toast.error(tb("toasts.cancelFailed", { message: apiErrorLabel(err) }));
        }
      }}
    />
  );

  return (
    <div className="flex flex-col gap-4" data-slot="patient-appointments">
      {data.failed.map((k) => (
        <p key={k} className="text-xs text-destructive">
          {t(k === "medical" ? "loadFailedMedical" : "loadFailedService")}
        </p>
      ))}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t("upcoming")}</h3>
          {patient && data.upcoming.length > 0 && (
            <div className="flex items-center gap-1">
              <Button type="button" size="xs" variant="ghost" onClick={printUpcoming}>
                <HugeiconsIcon icon={PrinterIcon} className="size-3.5" />
                {t("printUpcoming")}
              </Button>
              <SendScheduleSmsButton result={upcomingResult()!} centerId={centerInfo?.id ?? center} size="xs" variant="ghost" />
            </div>
          )}
        </div>
        {/* What is loaded shows while the rest loads (e.g. sessions after a center switch), so a moving
            card and its Stop never disappear; "Loading…" only while nothing is there yet. */}
        {data.upcoming.length > 0 ? (
          data.upcoming.map((a) => card(a, false))
        ) : data.loading ? (
          <p className="text-sm text-muted-foreground">{tb("loading")}</p>
        ) : (
          <p className="text-sm text-muted-foreground">{t("noUpcoming")}</p>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{t("past")}</h3>
        {data.past.length > 0 ? (
          data.past.map((a) => card(a, true))
        ) : data.loading ? null : (
          <p className="text-sm text-muted-foreground">{t("noPast")}</p>
        )}
      </section>
    </div>
  );
}

function AppointmentCard({
  a,
  past,
  type,
  moving,
  actions,
  cancelling,
  onMove,
  onStopMove,
  onEdit,
  onAskCancel,
  onKeep,
  onCancel,
}: {
  a: PatientAppointment;
  past: boolean;
  type: { name: string; color: string | null } | undefined;
  moving: boolean;
  actions: RailActions;
  cancelling: boolean;
  onMove: () => void;
  onStopMove: () => void;
  onEdit: () => void;
  onAskCancel: () => void;
  onKeep: () => void;
  onCancel: (reason: string) => Promise<void>;
}) {
  const t = useTranslations("appointmentsBooking.patient");
  const tRoot = useTranslations();
  const label = useAppointmentLabel();
  const kindLabel = t(a.kind === "medical" ? "kindMedical" : "kindService");
  const status = labelText(tRoot, a.kind === "medical" ? "medical" : "therapy", a.stageLabel, a.status);

  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border p-3 text-sm",
        moving ? "border-primary bg-primary/10 ring-2 ring-primary" : "bg-card shadow-xs",
        past && "opacity-60",
      )}
      data-slot="patient-appointment"
    >
      <div className="flex items-center gap-2">
        <span
          className="size-2.5 shrink-0 rounded-full bg-muted-foreground"
          style={type?.color ? { backgroundColor: type.color } : undefined}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate font-medium">{type?.name ?? kindLabel}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">{kindLabel}</span>
      </div>
      <p className="tabular-nums first-letter:uppercase">{label(a.date, a.time)}</p>
      {(a.withLabel || past) && (
        <p className="truncate text-xs text-muted-foreground">
          {[a.withLabel, past ? status : null].filter(Boolean).join(" · ")}
        </p>
      )}

      {moving ? (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-xs font-medium text-primary">{t("moving")}</p>
          <Button size="xs" variant="outline" onClick={onStopMove}>
            {t("stopMove")}
          </Button>
        </div>
      ) : (
        (actions.move || actions.edit || actions.cancel) && (
          <div className="flex items-center gap-1">
            {actions.move && (
              <Button size="xs" variant="outline" onClick={onMove}>
                {t("move")}
              </Button>
            )}
            {actions.edit && (
              <Button size="xs" variant="ghost" onClick={onEdit}>
                {t("edit")}
              </Button>
            )}
            {actions.cancel && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button size="icon-xs" variant="ghost" className="ml-auto" aria-label={t("moreActions")}>
                    <HugeiconsIcon icon={MoreHorizontalIcon} strokeWidth={2} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onSelect={onAskCancel}>
                    {t("cancel")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )
      )}
      {actions.cancel && (
        <CancelAppointmentDialog
          open={cancelling}
          appointmentId={a.id}
          description={`${type?.name ?? kindLabel} · ${label(a.date, a.time)}`}
          onKeep={onKeep}
          onCancel={onCancel}
        />
      )}
    </div>
  );
}

/**
 * Edit a medical appointment from the rail: the shared CitaModal in edit mode (it hosts CitaActions).
 * Doctors come from the appointment's own center.
 */
export function EditAppointmentModal({
  cita,
  patient,
  center,
  appointmentTypes,
  allowedActions,
  onClose,
  onSaved,
}: {
  cita: Cita;
  /** The row's `allowedActions` when the caller has them (the Citas day list). */
  allowedActions?: string[] | null;
  /** The patient on screen: the dialog needs it to save (edit mode locks the patient field). */
  patient: Paciente | null;
  center: string | undefined;
  appointmentTypes: TipoCita[];
  onClose: () => void;
  onSaved: (saved?: Cita) => void;
}) {
  const doctorsCenter = cita.clinicId ?? center;
  const medicosRes = useResource<Personal[]>(() => listStaffByFunction("doctor", doctorsCenter), [doctorsCenter]);
  const medicos = medicosRes.state.kind === "ok" ? medicosRes.state.data : [];
  return (
    <CitaModal
      open
      fecha={cita.date}
      cita={cita}
      pacienteInicial={patient}
      centroId={doctorsCenter ?? undefined}
      tipos={appointmentTypes}
      medicos={medicos}
      canal="callcenter"
      allowedActions={allowedActions}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onSaved={onSaved}
    />
  );
}
