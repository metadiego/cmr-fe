"use client"

import { SectionBoundary } from "@/components/kit/section-boundary"
import * as React from "react"
import { useTranslations, useFormatter } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { SmartPhone01Icon } from "@hugeicons/core-free-icons"

import type { PatientDay, PatientKind } from "@/lib/frontdesk/patient-day"
import type { PatientDayData } from "@/hooks/use-patient-day"
import {
  PatientDetail,
  type ScheduleRequest,
} from "@/components/patient-desk/patient-detail"
import { PatientChips } from "@/components/patient-desk/patient-chips"
import { cn } from "@/lib/utils"
import { Tooltip } from "@/components/ui/tooltip"
import { usePatientsPriorityFlags } from "@/hooks/use-patients-priority-flags"
import { useFillViewportHeight } from "@/hooks/use-fill-viewport-height"
import { PriorityFlagPill } from "@/components/clientes/priority-flags-badges"
import { fmtHora } from "@/components/frontdesk/frontdesk-board.helpers"
import {
  deskListIcon,
  deskListColorClass,
} from "@/components/desk-lists/registry"
import { PharmacyOnlyRow } from "@/components/desk-lists/pharmacy-only-row"
import type { DeskListView } from "@/hooks/use-desk-lists-today"
import type { DeskListPatientEntry } from "@/lib/api/desk-lists"

interface Props {
  /** The list updates itself (the day's stream is connected): a small dot before the count. */
  live?: boolean
  /** Right side of the list header (e.g. the consultations in the room). */
  headerEnd?: React.ReactNode
  patients: PatientDay[]
  data: PatientDayData
  /** patientId → arrivedAt (ISO), cmr-be #802: who checked themselves in via the QR today. */
  selfCheckedIn?: Map<string, string>
  /** cmr-be #804: active desk lists, same mini-icon treatment as selfCheckedIn — data-driven, so a
   * row can carry one icon per list it's actually in. */
  deskLists?: DeskListView[]
  onDeskListsChanged?: () => void
  /** cmr-be #805: pharmacy-only bookings for the ACTIVE desk-list filter — no board row exists for
   * these, so they're painted after the board's own rows, from the list's own entries. */
  pharmacyOnly?: DeskListPatientEntry[]
  activeDeskList?: DeskListView
  kind: PatientKind
  /** The board's service filter: the selected patient's therapies show only that one (owner, 11-nov). */
  serviceFilter?: string | null
  date: string
  centerId: string | undefined
  selectedId: string | null
  onSelect: (id: string) => void
  /** The toolbar's «Citar» is hidden in this center: the patient's own one shows instead. */
  showBook: boolean
  onSchedule: (r: ScheduleRequest) => void
  onScheduleConsultation: (r: ScheduleRequest) => void
}

// Master/detail: the day's patients on the left, the selected one's services on the right.
// The list scrolls on its own so the detail stays in view on a wide screen.
export function PatientListView({
  live,
  headerEnd,
  patients,
  data,
  selfCheckedIn,
  deskLists = [],
  onDeskListsChanged,
  pharmacyOnly = [],
  activeDeskList,
  kind,
  serviceFilter,
  date,
  centerId,
  selectedId,
  onSelect,
  showBook,
  onSchedule,
  onScheduleConsultation,
}: Props) {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  const format = useFormatter()
  // Each patient's priority flags sit next to their record, so they show without selecting anyone.
  const flags = usePatientsPriorityFlags(
    patients.map((p) => p.patientId),
    centerId
  )
  const selected = patients.find((p) => p.patientId === selectedId) ?? null
  // On desktop both panels run to the bottom of the window (minus the page's bottom padding) and
  // scroll on their own; on narrow screens they stack at their natural height.
  const gridRef = React.useRef<HTMLDivElement>(null)
  const fillHeight = useFillViewportHeight(gridRef)
  return (
    <div
      ref={gridRef}
      style={fillHeight ? { height: fillHeight } : undefined}
      className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(280px,360px)_1fr]"
    >
      {/* The count heads the list it counts: it follows the tab, filters and search, so it is "patients
          in this list", not the day's bookings (owner, 17-nov-2026). */}
      <div className="flex max-h-[70vh] min-h-0 flex-col rounded-xl border bg-card shadow-xs lg:max-h-none">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-3 py-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            {live && (
              <Tooltip content={t("live")}>
                <span
                  className="relative flex size-2"
                  role="status"
                  aria-label={t("live")}
                >
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-success-foreground opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-success-foreground" />
                </span>
              </Tooltip>
            )}
            {t("patientsCount", { n: patients.length + pharmacyOnly.length })}
          </span>
          {headerEnd}
        </div>
        <ul
          // relative on both scroll boxes: hidden (sr-only) text inside is absolute, and without an
          // anchor here it lands below the window and the whole page scrolls into empty space.
          className="relative min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2"
          aria-label={t("patients")}
        >
          {patients.map((p) => (
            <li key={p.patientId}>
              <button
                type="button"
                onClick={() => onSelect(p.patientId)}
                aria-current={p.patientId === selectedId}
                className={cn(
                  "w-full rounded-lg border px-3 py-2 text-left transition",
                  p.patientId === selectedId
                    ? "border-primary/40 bg-primary/10"
                    : "hover:bg-muted/60",
                  p.allCancelled && "opacity-60"
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold">
                    {p.name || "—"}
                  </span>
                  {/* Llegada real (presente), no la hora de la cita — el dueño lo pidió 10-oct-2026: la
                    cola se ordena por llegada, así que la lista debe mostrar eso, no la cita. La cita
                    queda en el tooltip (misma frase que ya usa el panel de detalle). */}
                  {/* Present = a check and the time in green; the word is on hover, it repeated on every row
                      and cut the names (owner, 26-dic-2026). */}
                  <span
                    className={cn(
                      "shrink-0 text-[11px] tabular-nums",
                      p.presentAt
                        ? "rounded-full bg-emerald-600 px-1.5 font-semibold text-white"
                        : "font-mono text-muted-foreground"
                    )}
                    title={
                      p.presentAt
                        ? [t("presentAt", { time: fmtHora(p.presentAt) }), p.earliestTime && t("firstAt", { time: p.earliestTime })].filter(Boolean).join(" · ")
                        : undefined
                    }
                  >
                    {p.presentAt ? (
                      <>
                        <span aria-hidden>✓ </span>
                        <span className="sr-only">{t("presentAt", { time: "" })}</span>
                        {fmtHora(p.presentAt)}
                      </>
                    ) : (
                      (p.earliestTime ?? "")
                    )}
                  </span>
                </div>
                <div className="mb-1 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                  {p.record ? (
                    <span className="mr-0.5">#{p.record}</span>
                  ) : null}
                  {p.doctorName && (
                    <span className="mr-0.5 font-medium text-foreground/80">
                      · {p.doctorName}
                    </span>
                  )}
                  {selfCheckedIn?.has(p.patientId) && (
                    <Tooltip
                      content={tRoot("selfCheckIn.arrivedIconTooltip", {
                        time: format.dateTime(
                          new Date(selfCheckedIn.get(p.patientId)!),
                          "time"
                        ),
                      })}
                    >
                      <HugeiconsIcon
                        icon={SmartPhone01Icon}
                        className="size-3 shrink-0 text-muted-foreground/60"
                      />
                    </Tooltip>
                  )}
                  {deskLists.map((l) => {
                    const addedAt = l.addedAt.get(p.patientId)
                    if (addedAt == null) return null
                    const label = tRoot.has(l.labelKey)
                      ? tRoot(l.labelKey)
                      : l.slug
                    return (
                      <Tooltip
                        key={l.slug}
                        content={tRoot("deskLists.sinceTooltip", {
                          label,
                          time: format.dateTime(new Date(addedAt), "time"),
                        })}
                      >
                        <HugeiconsIcon
                          icon={deskListIcon(l.icon)}
                          className={cn(
                            "size-3 shrink-0",
                            deskListColorClass(l.color)
                          )}
                        />
                      </Tooltip>
                    )
                  })}
                  {(flags.byPatient.get(p.patientId) ?? []).map((f) => (
                    <PriorityFlagPill
                      key={f.slug}
                      flag={f}
                      label={tRoot.has(f.labelKey) ? tRoot(f.labelKey) : f.slug}
                      compact
                    />
                  ))}
                </div>
                <PatientChips patient={p} data={data} compact />
              </button>
            </li>
          ))}
          {activeDeskList &&
            pharmacyOnly.map((entry) => (
              <PharmacyOnlyRow
                key={entry.patientId}
                entry={entry}
                list={activeDeskList}
                center={centerId}
                onCancelled={() => onDeskListsChanged?.()}
              />
            ))}
        </ul>
      </div>
      <div className="relative min-w-0 overflow-y-auto rounded-xl border bg-card p-4 shadow-xs">
        {selected ? (
          <SectionBoundary key={selected.patientId}>
            <PatientDetail
              key={selected.patientId}
              patient={selected}
              data={data}
              kind={kind}
              serviceFilter={serviceFilter}
              date={date}
              centerId={centerId}
              showBook={showBook}
              onSchedule={onSchedule}
              onScheduleConsultation={onScheduleConsultation}
              onFlagsChange={() => flags.reload(selected.patientId)}
              deskLists={deskLists}
              onDeskListsChanged={onDeskListsChanged}
            />
          </SectionBoundary>
        ) : (
          <p className="py-16 text-center text-sm text-muted-foreground">
            {t("pickPatient")}
          </p>
        )}
      </div>
    </div>
  )
}
