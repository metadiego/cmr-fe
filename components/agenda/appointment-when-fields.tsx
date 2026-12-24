"use client";

import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";

import { Field } from "@/components/kit/form-dialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { SlotPicker, type Slot } from "@/components/agenda/slot-picker";
import { useWeekFree } from "@/hooks/use-week-free";
import { dayParts, shiftWeek, weekStrip } from "@/lib/agenda/appointment-when";
import { parseDayUTC, todayPR } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";

type Holiday = { name: string; blocksSchedule: boolean };

// The «Cuándo» side of the appointment dialog (components/agenda/cita-modal.tsx). A week strip (Monday
// to Saturday, each day with the type's free places that day) with ‹ › to move a week and «Elegir otra
// fecha…» for the calendar, the picked day spelled out, then its hours split into morning and
// afternoon. A full hour can still be
// picked (the BE warns); a past day or one closed by a holiday cannot.
export function AppointmentWhenFields({
  date,
  onDateChange,
  dateLocked,
  min,
  slots,
  time,
  onTimeChange,
  holiday,
  clinicId,
  typeId,
  shortcuts,
}: {
  date: string;
  onDateChange: (date: string) => void;
  /** Edit mode: a new date is a reschedule, not an edit. */
  dateLocked?: boolean;
  /** Earliest pickable day (YYYY-MM-DD) — APPOINTMENT_DATE_IN_PAST (cmr-be #697): the BE never books a past day. */
  min?: string;
  slots: Slot[];
  time: string;
  onTimeChange: (time: string) => void;
  holiday?: Holiday | null;
  /** For the strip's per-day free places. */
  clinicId: string;
  typeId: string;
  /** Quick days above the week strip (a return visit: 1 week, 2 weeks…). */
  shortcuts?: React.ReactNode;
}) {
  const t = useTranslations("agenda.modal");
  const tSlot = useTranslations("agenda.slot");
  const format = useFormatter();
  const today = todayPR();
  // With no day chosen yet the strip opens on the first bookable week, and no day shows as picked.
  const day = date ? date.slice(0, 10) : (min ?? today);
  const week = weekStrip(day, dateLocked ? "0000-00-00" : (min ?? "0000-00-00"));
  const free = useWeekFree(clinicId, dateLocked ? [] : week.map((d) => d.date), typeId);
  const slotFull = !!time && slots.some((s) => s.time === time && s.vacios <= 0);
  const closed = !dateLocked && !!holiday?.blocksSchedule;
  const picked = parseDayUTC(day);
  const parts = dayParts(slots);
  const label = (d: string, f: "dayWeekdayOnly" | "dayWeekdayLong") => {
    const x = parseDayUTC(d);
    return x ? format.dateTime(x, f) : d;
  };

  return (
    <>
      <Field label={t("date")} required>
        {shortcuts && <div className="mb-2">{shortcuts}</div>}
        <div className="flex items-stretch gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-auto w-8 shrink-0"
            aria-label={t("previousWeek")}
            disabled={dateLocked || (!!min && week[0].date <= min)}
            onClick={() => onDateChange(shiftWeek(day, -1, min ?? today))}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
          </Button>
          <div className="grid flex-1 grid-cols-6 gap-1.5">
            {week.map((d) => {
              const { free: n = null, closed: closedBy = null } = free[d.date] ?? {};
              const on = !!date && d.date === day && !closedBy && !closed;
              // Off = plain grey text, no box: a day that cannot be picked does not look like a button.
              const off = !on && (dateLocked || d.past || !!closedBy);
              return (
                <button
                  key={d.date}
                  type="button"
                  disabled={dateLocked || off}
                  aria-pressed={on}
                  aria-label={label(d.date, "dayWeekdayLong") + (closedBy ? `, ${t("closedDay")}` : "")}
                  title={closedBy ?? undefined}
                  onClick={() => onDateChange(d.date)}
                  className={cn(
                    "flex min-w-0 flex-col items-center rounded-lg border px-1 py-1.5 text-center transition-colors",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : off
                        ? "border-transparent text-muted-foreground/70"
                        : "bg-card hover:border-primary",
                  )}
                >
                  <span className={cn("text-[11px] capitalize", on ? "opacity-85" : !off && "text-muted-foreground")}>
                    {label(d.date, "dayWeekdayOnly")}
                  </span>
                  <span className={cn("text-base leading-tight tabular-nums", off ? "font-normal" : "font-semibold")}>{d.date.slice(8, 10).replace(/^0/, "")}</span>
                  <span
                    className={cn(
                      "h-4 truncate text-[10.5px] font-medium tabular-nums",
                      !on && !off && "text-muted-foreground",
                    )}
                  >
                    {d.past ? "" : closedBy ? t("closedDay") : n != null ? tSlot("free", { n }) : ""}
                  </span>
                </button>
              );
            })}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-auto w-8 shrink-0"
            aria-label={t("nextWeek")}
            disabled={dateLocked}
            onClick={() => onDateChange(shiftWeek(day, 1, min ?? today))}
          >
            <HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
          </Button>
        </div>
        {/* The picked day spelled out (on the phone people say "el jueves"); it opens the calendar for
            a day outside this week. */}
        <div className="mt-1.5 flex items-center gap-2 text-sm">
          <DatePicker
            variant="button"
            displayFormat="dayWeekdayShort"
            value={date ? day : ""}
            onChange={(v) => v && onDateChange(v)}
            min={min}
            disabled={dateLocked}
            aria-label={t("otherDate")}
            title={t("otherDate")}
            className="h-8 w-auto px-2.5"
          />
          {picked && !dateLocked && <span className="text-xs text-muted-foreground">{t("otherDateHint")}</span>}
        </div>
      </Field>

      <Field label={t("time")} required>
        {holiday && (
          <p role="status" className="mb-2 text-sm text-muted-foreground">
            {closed ? t("holidayClosed", { name: holiday.name }) : t("holidayInfo", { name: holiday.name })}
          </p>
        )}
        {closed ? null : slots.length === 0 ? (
          <SlotPicker slots={slots} value={time} onChange={onTimeChange} variant="chips" />
        ) : (
          <div className="space-y-3">
            {(
              [
                ["morning", parts.morning],
                ["afternoon", parts.afternoon],
              ] as const
            )
              .filter(([, list]) => list.length > 0)
              .map(([part, list]) => (
                <div key={part} className="space-y-1.5">
                  <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{t(part)}</p>
                  <SlotPicker slots={list} value={time} onChange={onTimeChange} variant="chips" />
                </div>
              ))}
          </div>
        )}
        {/* Non-blocking: the chosen hour has no place left. The BE books it anyway, so the FE warns. */}
        {slotFull && (
          <p className="mt-1.5 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-xs text-warning-foreground">
            {t("slotFullWarn")}
          </p>
        )}
      </Field>
    </>
  );
}
