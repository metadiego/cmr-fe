"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TimeOption } from "@/lib/agenda/booking/series-booking";
import { firstStart, startHours } from "@/lib/agenda/booking/start-hours";
import { formatTime12 } from "@/lib/format/time12";
import { cn } from "@/lib/utils";

// The start time of one booking row: a select with each time's free places. When the service starts every
// few minutes that list has over a hundred entries, so it is two: the hour, then the starts of that hour.
// Choosing an hour takes its first free start.

export function StartTimeSelect({
  options,
  value,
  onChange,
  disabled,
  hint,
  hintOnlyInMenu = false,
  className,
}: {
  options: TimeOption[];
  value: string;
  onChange: (time: string) => void;
  disabled?: boolean;
  /** The text after a time (free places, or why it cannot be booked). */
  hint: (o: TimeOption) => string | null;
  /** Long hints: the menu says them, the closed select shows only the time. */
  hintOnlyInMenu?: boolean;
  className?: string;
}) {
  const t = useTranslations("appointmentsBooking.series");
  const format = useFormatter();
  const hours = React.useMemo(() => startHours(options), [options]);
  const trigger = cn("tabular-nums", hintOnlyInMenu && "[&_[data-hint]]:hidden", className);

  const text = (o: TimeOption) => {
    const said = hint(o);
    return (
      <>
        <span className="tabular-nums">{formatTime12(format, o.time)}</span>
        {said && (
          <span data-hint className={cn("text-xs", o.full ? "text-warning-foreground" : "text-muted-foreground")}>
            {said}
          </span>
        )}
      </>
    );
  };
  const starts = (list: TimeOption[]) => (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger size="sm" aria-label={t("time")} className={trigger}>
        <SelectValue placeholder={t("time")} />
      </SelectTrigger>
      <SelectContent>
        {list.map((o) => (
          <SelectItem key={o.time} value={o.time} disabled={o.disabled}>
            {text(o)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  if (!hours) return starts(options);

  const hour = value.slice(0, 2);
  const chosen = hours.find((h) => h.hour === hour);
  const startOf = (list: TimeOption[]) => firstStart(list, (o) => !o.disabled && !o.full, (o) => !o.disabled);
  return (
    <span className="inline-flex items-center gap-2">
      <Select
        value={chosen ? hour : ""}
        onValueChange={(h) => {
          const first = startOf(hours.find((g) => g.hour === h)?.starts ?? []);
          if (first) onChange(first.time);
        }}
        disabled={disabled}
      >
        <SelectTrigger size="sm" aria-label={t("hour")} className="w-32 tabular-nums [&_[data-hint]]:hidden">
          <SelectValue placeholder={t("hour")} />
        </SelectTrigger>
        <SelectContent>
          {hours.map((g) => {
            const first = startOf(g.starts);
            // An hour with a free start needs no words; a full or closed one says why.
            const why = first && !first.full ? null : hint(first ?? g.starts[0]);
            return (
              <SelectItem key={g.hour} value={g.hour} disabled={!first}>
                <span className="tabular-nums">{formatTime12(format, `${g.hour}:00`)}</span>
                {why && (
                  <span data-hint className={cn("text-xs", first ? "text-warning-foreground" : "text-muted-foreground")}>
                    {why}
                  </span>
                )}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      {chosen && starts(chosen.starts)}
    </span>
  );
}
