"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { TypeFilter } from "@/components/appointments-day/type-filter"
import {
  BOOKED_BY_ALL,
  BOOKED_BY_ME,
  type TypeOption,
} from "@/lib/appointments-day/day-list"
import { shiftDay } from "@/lib/agenda/appointment-form"
import type { Centro } from "@/lib/api/centers"
import { cn } from "@/lib/utils"

const ALL_CLINICS = "__all__"

/** A part of the joined day control: square inside, full height, a soft inset focus ring. */
const SEGMENT =
  "h-full rounded-none hover:bg-muted aria-expanded:bg-muted focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"

export interface StaffOption {
  id: string
  name: string
}

// The Citas screen's filters (docs/specs/citas-day-screen.md): the day (‹ date › Today), the clinic
// (all by default), the appointment types / services picked, who created it ("Booked by"), whose
// portfolio the patient is in ("Cartera"), and whether cancelled rows show. Everything wraps at 375px.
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
  includeCancelled,
  onIncludeCancelled,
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
  includeCancelled: boolean
  onIncludeCancelled: (v: boolean) => void
  /** The numbers row: a full-width line between the date bar and the filters. */
  kpis?: React.ReactNode
  /** Right end of the date bar (the Exportar menu). */
  actions?: React.ReactNode
}) {
  const t = useTranslations("appointmentsDay")
  const cancelledId = React.useId()
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="flex items-center gap-2">
        {/* One joined control: previous · day · next, one height, hairlines between, an inset focus
            ring (the button's default 3px ring looked like a heavy frame once the calendar closed). */}
        <div className="inline-flex h-8 items-stretch overflow-hidden rounded-md border bg-card shadow-xs">
          <Button
            variant="ghost"
            size="icon-sm"
            className={SEGMENT}
            onClick={() => onDate(shiftDay(date, -1))}
            aria-label={t("prevDay")}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
          </Button>
          <DatePicker
            value={date}
            onChange={(d) => d && onDate(d)}
            variant="button"
            displayFormat="dayWeekdayShort"
            className={cn(
              SEGMENT,
              "border-y-0 border-x-border bg-transparent px-3 font-medium"
            )}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            className={SEGMENT}
            onClick={() => onDate(shiftDay(date, 1))}
            aria-label={t("nextDay")}
          >
            <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="bg-card shadow-xs"
          onClick={() => onDate(today)}
          disabled={date === today}
        >
          {t("today")}
        </Button>
      </div>

      {actions && <div className="ml-auto">{actions}</div>}

      {kpis && <div className="w-full">{kpis}</div>}

      {clinics.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            {t("clinic.label")}
          </span>
          <Select
            value={clinic ?? ALL_CLINICS}
            onValueChange={(v) => onClinic(v === ALL_CLINICS ? null : v)}
          >
            <SelectTrigger
              size="sm"
              className="w-44"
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

      <div className="flex items-center gap-2">
        <Switch
          id={cancelledId}
          checked={includeCancelled}
          onCheckedChange={onIncludeCancelled}
        />
        <Label htmlFor={cancelledId} className="text-sm font-normal">
          {t("showCancelled")}
        </Label>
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
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      <Select
        value={value ?? ""}
        onValueChange={onChange}
        disabled={value === null}
      >
        <SelectTrigger size="sm" className="w-44" aria-label={label}>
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
