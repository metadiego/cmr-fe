"use client"

import { useTranslations } from "next-intl"

import { HugeiconsIcon } from "@hugeicons/react"
import {
  Alert02Icon,
  Calendar03Icon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  Time04Icon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons"

import { Stat, StatGrid } from "@/components/kit/panel"
import { Skeleton } from "@/components/ui/skeleton"
import {
  dayKpis,
  todaySummary,
  type DayListRow,
} from "@/lib/appointments-day/day-list"

// The Citas screen's one row of numbers (owner, 25-nov; Asistidos split out from Presentes and
// Confirmados counting arrivals, 01-dic): Citados / Confirmados / Presentes / Asistidos from the rows
// on screen (they follow every filter), plus Late / Upcoming only for today. Logic in
// lib/appointments-day/day-list.ts (`dayKpis`, `todaySummary`).
export function DayKpis({
  rows,
  nowHHmm,
}: {
  /** null while loading; a failed read shows "—". */
  rows: DayListRow[] | null | "fail"
  /** Center time when the day is today, else null (no Late / Upcoming). */
  nowHHmm: string | null
}) {
  const t = useTranslations("appointmentsDay.kpi")
  const loading = rows === null
  const data = Array.isArray(rows) ? rows : null
  const kpis = data ? dayKpis(data) : null
  const today = data && nowHHmm ? todaySummary(data, nowHHmm) : null
  const value = (n: number | undefined) =>
    loading ? (
      <Skeleton aria-hidden className="my-1 h-7 w-12" />
    ) : n === undefined ? (
      <span className="text-muted-foreground">—</span>
    ) : (
      n
    )

  const icon = (i: typeof Calendar03Icon) => (
    <HugeiconsIcon icon={i} strokeWidth={2} />
  )

  return (
    <div aria-busy={loading || undefined}>
      <StatGrid variant="cards" cols={nowHHmm ? 6 : 4}>
        <Stat
          label={t("booked")}
          value={value(kpis?.booked)}
          icon={icon(Calendar03Icon)}
        />
        <Stat
          label={t("confirmed")}
          value={value(kpis?.confirmed)}
          icon={icon(CheckmarkCircle02Icon)}
        />
        <Stat
          label={t("arrived")}
          value={value(kpis?.arrived)}
          tone="primary"
          icon={icon(UserCheck01Icon)}
        />
        <Stat
          label={t("attended")}
          value={value(kpis?.attended)}
          icon={icon(CheckmarkBadge01Icon)}
        />
        {nowHHmm && (
          <>
            <Stat
              label={t("late")}
              value={value(today?.late)}
              tone={today && today.late > 0 ? "danger" : "muted"}
              icon={icon(Alert02Icon)}
            />
            <Stat
              label={t("upcoming")}
              value={value(today?.upcoming)}
              icon={icon(Time04Icon)}
            />
          </>
        )}
      </StatGrid>
    </div>
  )
}
