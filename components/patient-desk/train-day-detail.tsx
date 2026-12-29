"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { formatTime12 } from "@/lib/format/time12";
import type { PatientTrain } from "@/lib/api/resources";
import type { SeriesRow } from "@/lib/agenda/booking/series";
import { sameDaySessions, trainSchedule } from "@/lib/agenda/booking/train-rows";
import { closingOf, type SlotWhy } from "@/lib/agenda/booking/train-why";
import type { ExistingSession } from "@/hooks/use-train-series-availability";
import { cn } from "@/lib/utils";

// The timetable under one date of the patient desk's therapy form: one line per therapy with the start
// and end the BE planned and its minutes, its notes under the name (the body of the date's card). A therapy the patient already has that day is marked on its own line, red, with the time and
// status of what is booked, so it can be taken off right there. Each therapy can be taken off that date
// (never the last one) and put back from the chips below.

// The stage labels a booked session names (`therapyBooking.sessionStatus.*`); cancelled ones never show.
const STATUS_KEYS = ["upcoming", "waiting", "in_therapy", "done"] as const;
const SHORT_REASONS: Record<string, "whyFull" | "whyNoStaff" | "whyOverMax" | "whyHoliday"> = {
  "therapies.full": "whyFull",
  "therapies.noStaff": "whyNoStaff",
  "therapies.overMaxPerPatient": "whyOverMax",
  "therapies.holiday": "whyHoliday",
};

/**
 * One short line for an arrival hour, from the BE's plan: when the patient leaves if it is free, else
 * which therapy does not fit and why (room full, no staff, over the per-patient limit, holiday), or by
 * how many minutes the visit ends after closing. Overbookable hours start with «sobrecupo».
 */
export function useWhyText(serviceName: (id: string) => string): (why: SlotWhy, train: PatientTrain | undefined) => string {
  const t = useTranslations("therapyBooking");
  const format = useFormatter();
  return (why, train) => {
    if (why.kind === "free") return why.endsAt ? t("leaves", { time: formatTime12(format, why.endsAt) }) : t("free");
    const therapy = why.serviceId ? serviceName(why.serviceId) : t("theVisit");
    const closing = closingOf(train);
    const short =
      why.lateBy !== null && why.endsAt && closing
        ? t("whyPastClosing", { end: formatTime12(format, why.endsAt), n: why.lateBy, closing: formatTime12(format, closing) })
        : SHORT_REASONS[why.reasons[0] ?? ""]
          ? t(SHORT_REASONS[why.reasons[0]], { therapy })
          : t("whyOther", { therapy });
    return why.kind === "overbook" ? `${t("overbookShort")} · ${short}` : short;
  };
}

export function TrainDayDetail({
  row,
  train,
  sessions,
  serviceIds,
  removed,
  runOut,
  serviceName,
  disabled,
  why,
  freeAlt,
  left,
  others,
  onUseTime,
  onRemove,
  onRestore,
}: {
  row: SeriesRow;
  train: PatientTrain | undefined;
  sessions: ExistingSession[];
  /** That day's therapies (tick order). */
  serviceIds: string[];
  /** Ticked therapies taken off that day. */
  removed: string[];
  /** Ticked therapies left out of that day because their sessions ran out on earlier dates. */
  runOut: string[];
  serviceName: (id: string) => string;
  disabled: boolean;
  /** What the plan says about the row's hour. */
  why: SlotWhy | null;
  /** The nearest free hour that day, to offer when the row's hour does not fit. */
  freeAlt: string | null;
  /** Sessions of each therapy left once this visit is booked (absent while the balance loads). */
  left?: Record<string, number>;
  /** The patient's other appointments that day (another therapy, a medical one), by time. */
  others: { time: string | null; name: string }[];
  onUseTime: (time: string) => void;
  onRemove: (id: string) => void;
  onRestore: (id: string) => void;
}) {
  const t = useTranslations("therapyBooking");
  const tStatus = useTranslations("therapyBooking.sessionStatus");
  const format = useFormatter();
  const booked = new Map<string, ReturnType<typeof sameDaySessions>[number]>();
  for (const s of sameDaySessions(sessions, row.date, serviceIds)) if (!booked.has(s.serviceId)) booked.set(s.serviceId, s);
  const plan = trainSchedule(train, row.time);
  // Without a plan for that hour (closed, holiday) the therapies are still listed, without times.
  const lines = plan
    ? plan.legs
    : serviceIds.map((serviceId) => ({ serviceId, start: null, end: null, minutes: null, parallel: false, together: false }));
  const canRemove = serviceIds.length > 1;
  const whyText = useWhyText(serviceName);
  // The therapy that does not fit at this hour is marked on its line (overbooking or not bookable).
  const stuck = why && why.kind !== "free" ? why : null;

  return (
    <div className="@container flex flex-col gap-3 pb-3">
      <ol className="divide-y border-t px-4 tabular-nums" aria-label={t("daySchedule")}>
        {lines.map((leg) => {
          const had = booked.get(leg.serviceId);
          const label = had?.label;
          const status = label && (STATUS_KEYS as readonly string[]).includes(label) ? tStatus(label as (typeof STATUS_KEYS)[number]) : null;
          const after = left?.[leg.serviceId];
          return (
            <li
              key={leg.serviceId}
              className="grid grid-cols-[minmax(0,1fr)_auto_1.5rem] items-baseline gap-x-4 gap-y-0.5 py-3 @md:grid-cols-[10.5rem_minmax(0,1fr)_auto_1.5rem]"
            >
              <span className={cn("col-span-full font-medium whitespace-nowrap @md:col-span-1", !leg.start && "text-muted-foreground")}>
                {leg.start && leg.end ? `${formatTime12(format, leg.start)} – ${formatTime12(format, leg.end)}` : "—"}
              </span>
              {/* The name, then its notes on a line of their own: they wrap, nothing is cut. */}
              <div className="min-w-0 space-y-0.5">
                <p
                  className={cn(
                    "font-medium",
                    stuck?.serviceId === leg.serviceId && "text-warning-foreground",
                    had && "text-destructive",
                  )}
                >
                  {serviceName(leg.serviceId)}
                </p>
                {(leg.parallel || leg.together || after !== undefined) && (
                  <p className="text-xs text-muted-foreground">
                    {(leg.parallel || leg.together) && t("alongside")}
                    {(leg.parallel || leg.together) && after !== undefined && " · "}
                    {after !== undefined && (
                      <span className={after > 0 ? "text-success-foreground" : "text-warning-foreground"}>
                        {after > 0 ? t("leftAfterVisit", { n: after }) : t("lastOne")}
                      </span>
                    )}
                  </p>
                )}
                {had && (
                  <p className="text-xs text-destructive/80">
                    {had.time ? t("bookedAt", { time: formatTime12(format, had.time) }) : t("alreadyBooked", { n: 1 })}
                    {status && ` · ${status}`}
                  </p>
                )}
              </div>
              <span className="text-right text-muted-foreground">{leg.minutes !== null ? t("minutes", { n: leg.minutes }) : ""}</span>
              {canRemove ? (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  className={cn("self-center text-muted-foreground hover:text-destructive", had && "text-destructive")}
                  disabled={disabled}
                  aria-label={t("removeFromDay", { therapy: serviceName(leg.serviceId) })}
                  title={t("removeFromDay", { therapy: serviceName(leg.serviceId) })}
                  onClick={() => onRemove(leg.serviceId)}
                >
                  <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
                </Button>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ol>
      {others.length > 0 && (
        <p className="mx-4 rounded-lg bg-info/60 px-3 py-1.5 text-xs text-info-foreground tabular-nums">
          {t("sameDayOthers", {
            list: others.map((o) => (o.time ? `${formatTime12(format, o.time)} ${o.name}` : o.name)).join(" · "),
          })}
        </p>
      )}
      {stuck && row.reason !== "duplicate" && (
        <div className="flex flex-wrap items-center justify-between gap-2 mx-4 rounded-lg bg-warning/40 px-3 py-2 text-xs text-warning-foreground">
          <span>
            {t(stuck.kind === "overbook" ? "whyOverbook" : "whyBlocked", {
              time: formatTime12(format, row.time),
              reason: whyText({ ...stuck, kind: "blocked" }, train),
            })}
          </span>
          {freeAlt && freeAlt !== row.time && (
            <Button type="button" size="xs" variant="outline" disabled={disabled} onClick={() => onUseTime(freeAlt)}>
              {t("useTime", { time: formatTime12(format, freeAlt) })}
            </Button>
          )}
        </div>
      )}
      {runOut.length > 0 && (
        <p className="px-4 text-xs text-muted-foreground">{t("runOutBefore", { list: runOut.map(serviceName).join(", ") })}</p>
      )}
      {removed.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 text-xs text-muted-foreground">
          <span>{t("notThisDay")}</span>
          {removed.map((id) => (
            <Button
              key={id}
              type="button"
              size="xs"
              variant="outline"
              disabled={disabled}
              title={t("restoreToDay", { therapy: serviceName(id) })}
              onClick={() => onRestore(id)}
            >
              <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
              {serviceName(id)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
