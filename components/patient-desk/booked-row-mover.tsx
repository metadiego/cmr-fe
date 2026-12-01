"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon } from "@hugeicons/core-free-icons";

import { shortTime } from "@/components/appointments-booking/booking-toolbar";
import { useDayAvailability } from "@/hooks/use-booking-availability";
import { dropPastTimes } from "@/lib/agenda/booking/availability";
import { checkMove } from "@/lib/agenda/booking/booked-move";
import type { PatientAppointment } from "@/lib/agenda/booking/patient-appointments";
import { rowTimeOptions } from "@/lib/agenda/booking/series-booking";
import { reagendarCitaAgenda } from "@/lib/api/citas";
import { reagendarSesion } from "@/lib/api/frontdesk";
import { toastError } from "@/lib/api/errors";
import { mostrarAvisos } from "@/lib/frontdesk/avisos";
import { nowTimePR } from "@/lib/format/fecha";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// One click on a «Ya agendadas» row's date (owner 1-dec-2026, spec
// docs/specs/cambiar-fecha-desde-ya-agendadas.md): the booking rows' own day picker and hour select, with
// each hour's free places from the same availability, then Mover. A session goes through PATCH
// /frontdesk/sessions/:id/agenda, a consultation through POST /appointments/:id/reschedule (which needs
// a reason: a default one unless typed), both in the row's OWN center. Slot warnings come back as toasts;
// business errors keep their labelKey (toastError). Only rendered when canMoveBooked said yes.
export function BookedRowMover({
  appointment: a,
  label,
  center,
  todayIso,
  onMoved,
}: {
  appointment: PatientAppointment;
  label: string;
  center: string | undefined;
  todayIso: string;
  onMoved: () => void;
}) {
  const t = useTranslations("therapyBooking.move");
  const tSeries = useTranslations("appointmentsBooking.series");
  const tDay = useTranslations("appointmentsBooking.day");
  const tRoot = useTranslations();
  const format = useFormatter();
  const tenant = a.centerId ?? center;
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(a.date.slice(0, 10));
  const [time, setTime] = React.useState(a.time ?? "");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const { day } = useDayAvailability({
    center: open ? tenant : undefined,
    kind: a.kind,
    typeId: a.typeId,
    date,
    patientId: undefined,
  });
  const slots = day && day !== "error" ? (date === todayIso ? dropPastTimes(day, todayIso, nowTimePR()) : day) : null;
  const options = time || slots ? rowTimeOptions(slots, time || slots?.slots[0]?.time || "") : [];
  const check = checkMove(a, date, time || undefined, todayIso);

  function onOpenChange(next: boolean) {
    if (next) {
      setDate(a.date.slice(0, 10));
      setTime(a.time ?? "");
      setReason("");
    }
    setOpen(next);
  }

  async function move() {
    if (!check.ok || busy) return;
    setBusy(true);
    try {
      if (a.kind === "medical") {
        const { advertencias } = await reagendarCitaAgenda(
          a.id,
          { date: check.date, time: check.time, reason: reason.trim() || t("defaultReason") },
          tenant,
        );
        mostrarAvisos(advertencias, tRoot, format);
      } else {
        const { warnings } = await reagendarSesion(a.id, check.date, tenant, check.time);
        mostrarAvisos(warnings, tRoot, format);
      }
      toast.success(t("moved"));
      setOpen(false);
      onMoved();
    } catch (err) {
      toastError(err, tRoot); // stays open: nothing typed is lost
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={t("open")}
          aria-label={t("open")}
          className="group -mx-1 inline-flex min-w-0 items-center gap-1 rounded px-1 text-left font-medium hover:bg-primary/10 hover:text-primary"
        >
          <span className="truncate first-letter:uppercase">{label}</span>
          <HugeiconsIcon icon={Calendar03Icon} className="size-3 shrink-0 opacity-50 group-hover:opacity-100" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-3 p-4">
        <p className="text-sm font-semibold">{t("title")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker
            variant="button"
            displayFormat="dayWeekdayShort"
            value={date}
            onChange={setDate}
            min={todayIso}
            aria-label={t("date")}
            className="h-8 w-36"
          />
          <Select value={time} onValueChange={setTime} disabled={options.length === 0}>
            <SelectTrigger size="sm" aria-label={tSeries("time")} className="w-36 tabular-nums">
              <SelectValue placeholder={tSeries("time")} />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.time} value={o.time} disabled={o.disabled}>
                  <span className="tabular-nums">{shortTime(o.time)}</span>
                  {!o.disabled && (
                    <span className={o.full ? "text-xs text-warning-foreground" : "text-xs text-muted-foreground"}>
                      {o.full ? tSeries("fullShort") : tDay("left", { n: o.free })}
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!check.ok && check.reason !== "unchanged" && check.reason !== "noDate" && (
          <p className="text-xs text-destructive">{t(`rejected.${check.reason}`)}</p>
        )}
        {a.kind === "medical" && (
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("reasonPh")}
            className="h-8"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void move();
              }
            }}
          />
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={busy}>
            {tRoot("common.cancel")}
          </Button>
          <Button type="button" size="sm" onClick={() => void move()} disabled={!check.ok || busy}>
            {busy ? tRoot("common.saving") : t("submit")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
