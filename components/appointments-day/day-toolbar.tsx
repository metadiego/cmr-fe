"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { Search01Icon } from "@hugeicons/core-free-icons"

import { DayStepper } from "@/components/kit/day-stepper"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { TypeFilter } from "@/components/appointments-day/type-filter"
import { StatusFilter } from "@/components/appointments-day/status-filter"
import {
  FILTER_CONTROL,
  FILTER_GROUP,
  FILTER_LABEL,
  FILTER_ROW,
} from "@/components/appointments-day/filter-layout"
import {
  BOOKED_BY_ALL,
  BOOKED_BY_ME,
  type TypeOption,
} from "@/lib/appointments-day/day-list"
import type { Centro } from "@/lib/api/centers"

const ALL_CLINICS = "__all__"
const CONFIRMED_ANY = "any"
const CONFIRMED_YES = "yes"
const CONFIRMED_NO = "no"

export interface StaffOption {
  id: string
  name: string
}

// The Citas screen's filters (docs/specs/citas-day-screen.md): the day (‹ date › Today), the clinic
// (all by default), the appointment types / services picked, who created it ("Booked by"), whose
// portfolio the patient is in ("Cartera"), the stage shown ("Estado"), whether it is confirmed
// ("Confirmada"), and whether cancelled rows show. The finder has its own line (with the cancelled
// switch at its right end); the filters share the line below. Everything wraps at 375px.
export function DayToolbar({
  date,
  today,
  onDate,
  clinics,
  clinic,
  onClinic,
  typeOptions,
  types,
  onTypes,
  bookedBy,
  onBookedBy,
  owner,
  onOwner,
  staff,
  operators,
  canBeMe,
  canBeMeOperator,
  statusOptions,
  statuses,
  onStatuses,
  confirmed,
  onConfirmed,
  includeCancelled,
  onIncludeCancelled,
  search,
  onSearch,
  kpis,
  actions,
}: {
  date: string
  today: string
  onDate: (d: string) => void
  /** The clinics the person reads; the filter shows only when there is more than one. */
  clinics: Centro[]
  /** One clinic, or null = all. */
  clinic: string | null
  onClinic: (c: string | null) => void
  /** The picker's entries; null while they load. */
  typeOptions: TypeOption[] | null
  types: string[]
  onTypes: (ids: string[]) => void
  /** null while it cannot be told yet (the person or the staff list still loading). */
  bookedBy: string | null
  onBookedBy: (v: string) => void
  /** "Operadora" (the patient's portfolio owner); null while it cannot be told yet. */
  owner: string | null
  onOwner: (v: string) => void
  /** The people who book (front desk and operator functions): the choices of "Agendada por". */
  staff: StaffOption[]
  /** The people holding the operator function: the only choices of the "Operadora" filter. */
  operators: StaffOption[]
  /** The person books (front desk or operator), so "Me" means something in "Agendada por". */
  canBeMe: boolean
  /** The person is an operator, so "Me" means something in the "Operadora" filter. */
  canBeMeOperator: boolean
  /** The "Estado" picker's stages (the day's, plus any picked); null while the day loads. */
  statusOptions: string[] | null
  statuses: string[]
  onStatuses: (stages: string[]) => void
  /** "Confirmada": only confirmed (true), only not confirmed (false), or both (null). */
  confirmed: boolean | null
  onConfirmed: (v: boolean | null) => void
  includeCancelled: boolean
  onIncludeCancelled: (v: boolean) => void
  /** The finder over the rows already loaded: name, phone (digits only) or record. */
  search: string
  onSearch: (v: string) => void
  /** The numbers row: a full-width line between the date bar and the filters. */
  kpis?: React.ReactNode
  /** Right end of the date bar (the Exportar menu). */
  actions?: React.ReactNode
}) {
  const t = useTranslations("appointmentsDay")
  const cancelledId = React.useId()
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <DayStepper date={date} today={today} onDate={onDate} showToday={false} />

      {actions && <div className="ml-auto">{actions}</div>}

      {kpis && <div className="w-full">{kpis}</div>}

      <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-3">
        <div className="relative w-full min-w-0 sm:w-auto sm:flex-1">
          <HugeiconsIcon
            icon={Search01Icon}
            strokeWidth={2}
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={t("search")}
            className="h-9 pl-9"
            aria-label={t("search")}
          />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Switch
            id={cancelledId}
            checked={includeCancelled}
            onCheckedChange={onIncludeCancelled}
          />
          <Label
            htmlFor={cancelledId}
            className="text-sm font-normal whitespace-nowrap"
          >
            {t("showCancelled")}
          </Label>
        </div>
      </div>

      <div className={FILTER_ROW}>
        {clinics.length > 1 && (
          <div className={FILTER_GROUP}>
            <span className={FILTER_LABEL}>{t("clinic.label")}</span>
            <Select
              value={clinic ?? ALL_CLINICS}
              onValueChange={(v) => onClinic(v === ALL_CLINICS ? null : v)}
            >
              <SelectTrigger
                size="sm"
                className={FILTER_CONTROL}
                aria-label={t("clinic.label")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CLINICS}>{t("clinic.all")}</SelectItem>
                <SelectSeparator />
                {clinics.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <TypeFilter options={typeOptions} picked={types} onChange={onTypes} />

        <StaffSelect
          label={t("bookedBy.label")}
          value={bookedBy}
          onChange={onBookedBy}
          staff={staff}
          canBeMe={canBeMe}
        />
        <StaffSelect
          label={t("owner.label")}
          value={owner}
          onChange={onOwner}
          staff={operators}
          canBeMe={canBeMeOperator}
        />

        <StatusFilter
          options={statusOptions}
          picked={statuses}
          onChange={onStatuses}
        />

        <div className={FILTER_GROUP}>
          <span className={FILTER_LABEL}>{t("confirmedFilter.label")}</span>
          <Select
            value={
              confirmed === null
                ? CONFIRMED_ANY
                : confirmed
                  ? CONFIRMED_YES
                  : CONFIRMED_NO
            }
            onValueChange={(v) =>
              onConfirmed(v === CONFIRMED_ANY ? null : v === CONFIRMED_YES)
            }
          >
            <SelectTrigger
              size="sm"
              className={FILTER_CONTROL}
              aria-label={t("confirmedFilter.label")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={CONFIRMED_ANY}>
                {t("confirmedFilter.any")}
              </SelectItem>
              <SelectSeparator />
              <SelectItem value={CONFIRMED_YES}>
                {t("confirmedFilter.yes")}
              </SelectItem>
              <SelectItem value={CONFIRMED_NO}>
                {t("confirmedFilter.no")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}

/** A "me / everyone / a staff member" select ("Booked by", "Operadora"). */
function StaffSelect({
  label,
  value,
  onChange,
  staff,
  canBeMe,
}: {
  label: string
  value: string | null
  onChange: (v: string) => void
  staff: StaffOption[]
  canBeMe: boolean
}) {
  const t = useTranslations("appointmentsDay")
  return (
    <div className={FILTER_GROUP}>
      <span className={FILTER_LABEL}>{label}</span>
      <Select
        value={value ?? ""}
        onValueChange={onChange}
        disabled={value === null}
      >
        <SelectTrigger size="sm" className={FILTER_CONTROL} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {canBeMe && (
            <SelectItem value={BOOKED_BY_ME}>{t("bookedBy.me")}</SelectItem>
          )}
          <SelectItem value={BOOKED_BY_ALL}>{t("bookedBy.all")}</SelectItem>
          {staff.length > 0 && <SelectSeparator />}
          {staff.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
