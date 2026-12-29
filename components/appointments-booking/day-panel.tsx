"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { inWindow, sessionCount, type BookingSlot, type DaySlots, type TimeWindow } from "@/lib/agenda/booking/availability";
import type { DayResult } from "@/hooks/use-booking-availability";
import { MoveAppointmentDialog } from "@/components/appointments-booking/move-appointment-dialog";
import { startHours } from "@/lib/agenda/booking/start-hours";
import { formatTime12 } from "@/lib/format/time12";
import { FROM_CLASS } from "@/components/appointments-booking/availability-month";
import { parseDayUTC } from "@/lib/format/fecha";
import { cn } from "@/lib/utils";

// The selected day's times: Morning and Afternoon groups, as many columns as fit an hour on one line.
// Open times are green with "{n} left"; full ones are dashed grey and still clickable (overbook); unavailable ones are dashed,
// inert, and say why on hover. Below the grid: the move dialog while moving an appointment, or the
// picked-time slot (`children`: the service booking dialog, or a medical no-permission note). Scrolls inside itself.
// The Day view shows it as the main area (`large`): bigger times, more per row, and "Closed" on a closed
// day (`closedLabel`), since its ‹ › walks every day.

export interface DayPanelMoving {
  /** The appointment's current day and time. */
  from: { date: string; time: string | null };
  /** Medical moves need a reason (POST /appointments/:id/reschedule); service moves do not. */
  needsReason: boolean;
  onConfirm: (reason?: string) => Promise<void>;
  onCancel: () => void;
}

export function DayPanel({
  date,
  typeName,
  day,
  window,
  picked,
  onPickTime,
  onRetry,
  moving,
  fullDayHref,
  large = false,
  closedLabel,
  dialogsOnly = false,
  children,
}: {
  date: string | undefined;
  typeName: string;
  day: DayResult | undefined;
  window: TimeWindow;
  picked: string | null;
  onPickTime: (time: string) => void;
  onRetry: () => void;
  moving?: DayPanelMoving;
  fullDayHref: string | undefined;
  /** Day view: the panel is the main area. */
  large?: boolean;
  /** The day is closed (Sunday, holiday): shown instead of its times. */
  closedLabel?: string;
  /** Week view: no day detail next to the week grid (owner, 2026-11-23) — only what a picked cell opens:
   *  the move dialog, or `children` (the service booking dialog / the medical note). */
  dialogsOnly?: boolean;
  /** Shown under the grid once a time is picked, not while moving: the service form, or a medical note. */
  children?: React.ReactNode;
}) {
  const t = useTranslations("appointmentsBooking.day");
  const tb = useTranslations("appointmentsBooking");
  const tRoot = useTranslations();
  const format = useFormatter();
  const d = date ? parseDayUTC(date) : null;

  if (!date || !d) {
    return (
      <aside className="flex min-h-0 flex-col" data-slot="day-panel">
        <EmptyState title={t("pickDay")} className="flex-1" />
      </aside>
    );
  }

  const slots = day && day !== "error" ? day.slots.filter((s) => inWindow(s.time, window)) : [];
  const morning = slots.filter((s) => inWindow(s.time, "morning"));
  const afternoon = slots.filter((s) => inWindow(s.time, "afternoon"));
  const pickedSlot = picked ? slots.find((s) => s.time === picked) : undefined;
  // Moving: the appointment's current hour on this day is painted solid primary («Actual»).
  const fromTime = moving && moving.from.date === date && moving.from.time ? formatTime12(format, moving.from.time) : undefined;
  const picks =
    picked && moving ? (
      <MoveAppointmentDialog
        key={`${date} ${picked}`}
        moving={moving}
        typeName={typeName}
        to={{ date, time: picked }}
        full={pickedSlot?.state === "full"}
        onClose={moving.onCancel}
      />
    ) : picked ? (
      <div className={cn(large && "w-full max-w-3xl")}>{children}</div>
    ) : null;

  if (dialogsOnly) return picks;

  return (
    // px-1 (not just pr-1): the picked time's ring + offset draws ~3px outside its box, and this
    // scroll container clips both axes — without left padding the first column's ring was cut off.
    <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto px-1 pt-0.5" data-slot="day-panel">
      <div className="flex flex-col gap-0.5">
        {/* Day view: the period row above already names the day. */}
        {!large && (
          <h3 className="text-sm font-semibold first-letter:uppercase">{format.dateTime(d, "dayWeekdayLong")}</h3>
        )}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate">{typeName}</span>
          {fullDayHref && (
            <Link
              href={fullDayHref}
              className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-medium text-primary hover:underline"
            >
              {t("openFullDay")}
              <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* New availability engine only (cmr-be #919): what it cannot check for this service. A notice, never a block. */}
      {!closedLabel && day && day !== "error" && day.engineWarnings?.map((w, i) => (
        <p key={i} role="note" className="rounded-md bg-warning/15 px-2.5 py-1.5 text-xs text-warning-foreground">
          {tRoot(`resources.engineWarning.${w.warning}`, { functions: (w.functions ?? []).join(" + ") })}
        </p>
      ))}
      {closedLabel ? (
        <EmptyState title={closedLabel} />
      ) : day === undefined ? (
        <p className="text-sm text-muted-foreground">{tb("loading")}</p>
      ) : day === "error" ? (
        <div className="flex items-center gap-2 text-sm text-destructive">
          {tb("month.errorRetry")}
          <Button variant="outline" size="xs" onClick={onRetry}>
            {tb("retry")}
          </Button>
        </div>
      ) : day === null ? (
        <EmptyState title={tb("month.notConfigured")} description={tb("month.notConfiguredHint")} />
      ) : slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">{day.droppedPast ? t("noMoreToday") : t("noTimes")}</p>
      ) : (
        <>
          {morning.length > 0 && (
            <TimeGroup title={t("morning")} day={day} slots={morning} picked={picked} onPick={onPickTime} large={large} fromTime={fromTime} />
          )}
          {afternoon.length > 0 && (
            <TimeGroup title={t("afternoon")} day={day} slots={afternoon} picked={picked} onPick={onPickTime} large={large} fromTime={fromTime} />
          )}
        </>
      )}

      {picks}
    </aside>
  );
}

// The second line of every hour box: one line, cut with an ellipsis, so every box is the same size
// whatever it says ("no disponible" wrapped to two lines and made those boxes taller; owner, 2026-11-23).
// The full reason is in the box's tooltip.
const SLOT_LABEL = "w-full truncate text-center text-[11px]";

// The hour is always one line: "10:00 a. m." broke before "m." in the narrow panel (owner, 2026-12-22).
// The grid's minimum column width leaves room for the longest hour, so it is never cut either.
const SLOT_TIME = "whitespace-nowrap font-medium tabular-nums";

function TimeGroup({
  title,
  day,
  slots,
  picked,
  onPick,
  large,
  fromTime,
}: {
  title: string;
  /** Its session length and start step turn an hour's free starts into sessions. */
  day: Pick<DaySlots, "sessionMinutes" | "stepMinutes">;
  slots: BookingSlot[];
  picked: string | null;
  onPick: (time: string) => void;
  large?: boolean;
  /** The moving appointment's current time on this day ("8:00 AM"), shown as «Actual», not bookable. */
  fromTime?: string;
}) {
  const t = useTranslations("appointmentsBooking.day");
  const tm = useTranslations("appointmentsBooking.move");
  const tRoot = useTranslations();
  const format = useFormatter();
  // Starts every few minutes: the hours first, and the starts of the one that is open.
  const hours = startHours(slots);
  const isFrom = (s: BookingSlot) => !!fromTime && formatTime12(format, s.time) === fromTime;
  const [opened, setOpened] = React.useState<string | null>(null);
  const holding = (test: (s: BookingSlot) => boolean) => hours?.find((h) => h.starts.some(test))?.hour;
  const openHour = opened ?? holding((s) => s.time === picked) ?? holding(isFrom) ?? null;
  const openStarts = hours?.find((h) => h.hour === openHour)?.starts;

  const gridClass = cn(
    "grid",
    large
      ? "grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2 @min-[640px]:grid-cols-6 @min-[960px]:grid-cols-8"
      : "grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5",
  );
  const timeClass = cn("flex w-full flex-col items-center rounded-md px-1", large ? "py-3 text-base" : "py-1.5 text-sm");
  const openClass = "border border-success-foreground/20 bg-success text-success-foreground hover:bg-success/70";
  const fullClass = "border border-dashed bg-muted/40 text-muted-foreground hover:bg-muted";

  const hourBox = (hour: string, starts: BookingSlot[]) => {
    const label = formatTime12(format, `${hour}:00`);
    const free = sessionCount(day, starts.reduce((n, s) => n + Math.max(s.free, 0), 0));
    const bookable = starts.some((s) => s.state !== "unavailable");
    const isOpen = hour === openHour;
    return (
      <button
        key={hour}
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpened(isOpen ? "" : hour)}
        className={cn(
          timeClass,
          free > 0 ? openClass : bookable ? fullClass : "border border-dashed text-muted-foreground/60",
          isOpen && "ring-2 ring-primary ring-offset-1",
        )}
      >
        <span className={SLOT_TIME}>{label}</span>
        <span className={SLOT_LABEL}>
          {starts.some(isFrom) ? tm("currentBadge") : free > 0 ? t("left", { n: free }) : t(bookable ? "full" : "unavailable")}
        </span>
      </button>
    );
  };

  return (
    <section className="flex flex-col gap-1.5">
      <h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
      {hours && <div className={gridClass}>{hours.map((h) => hourBox(h.hour, h.starts))}</div>}
      <div className={cn(gridClass, hours && openStarts && "rounded-lg border p-2")}>
        {(hours ? (openStarts ?? []) : slots).map((s) => {
          const isPicked = s.time === picked;
          const pickedRing = isPicked && "ring-2 ring-primary ring-offset-1";
          if (fromTime && formatTime12(format, s.time) === fromTime) {
            return (
              <span
                key={s.time}
                className={cn(timeClass, "border border-primary", FROM_CLASS)}
                aria-label={`${formatTime12(format, s.time)} · ${tm("currentBadge")}`}
              >
                <span className={SLOT_TIME}>{formatTime12(format, s.time)}</span>
                <span className={SLOT_LABEL}>{tm("currentBadge")}</span>
              </span>
            );
          }
          if (s.state === "unavailable") {
            const reason = s.reasonKey && tRoot.has(s.reasonKey) ? tRoot(s.reasonKey) : t("unavailable");
            return (
              <Tooltip key={s.time} content={reason} className="flex w-full">
                <span
                  className={cn(timeClass, "border border-dashed text-muted-foreground/60")}
                  aria-disabled
                  aria-label={`${formatTime12(format, s.time)} · ${reason}`}
                >
                  <span className={SLOT_TIME}>{formatTime12(format, s.time)}</span>
                  <span className={SLOT_LABEL}>{t("unavailable")}</span>
                </span>
              </Tooltip>
            );
          }
          if (s.state === "full" || s.free <= 0) {
            return (
              // A warning reason (e.g. noStaff) is said too: it does not block the booking.
              <Tooltip
                key={s.time}
                content={
                  s.reasonKey && tRoot.has(s.reasonKey)
                    ? `${tRoot(s.reasonKey)} ${t("fullTooltip")}`
                    : t("fullTooltip")
                }
                className="flex w-full"
              >
                <button
                  type="button"
                  className={cn(timeClass, fullClass, pickedRing)}
                  aria-pressed={isPicked}
                  onClick={() => onPick(s.time)}
                >
                  <span className={SLOT_TIME}>{formatTime12(format, s.time)}</span>
                  <span className={SLOT_LABEL}>{t("full")}</span>
                </button>
              </Tooltip>
            );
          }
          return (
            <button
              key={s.time}
              type="button"
              className={cn(timeClass, openClass, pickedRing)}
              aria-pressed={isPicked}
              onClick={() => onPick(s.time)}
            >
              <span className={SLOT_TIME}>{formatTime12(format, s.time)}</span>
              <span className={SLOT_LABEL}>{t("left", { n: s.free })}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
