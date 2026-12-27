"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
  Activity01Icon,
  ArrowDown01Icon,
  Calendar03Icon,
  Stethoscope02Icon,
  UserSwitchIcon,
} from "@hugeicons/core-free-icons"

import { useCan } from "@/hooks/use-can"
import { useBookableDeskLists } from "@/hooks/use-bookable-desk-lists"
import { DeskListBookingForm } from "@/components/desk-lists/desk-list-booking-form"
import { deskListIcon } from "@/components/desk-lists/registry"
import { DeskListBookingsSheet } from "@/components/desk-lists/desk-list-bookings-sheet"
import type { DeskListBookableItem } from "@/lib/api/desk-lists"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type BookPatient = { id: string; name: string }

// «Citar» toolbar menu (patient-desk.tsx): the two fixed médicos/servicios entries, plus one «Citar
// <label>» / «Citas de <label>» pair per cmr-be #805 bookable desk list for this center — data-driven
// (an empty `bookable` list, e.g. Bayamón today, adds nothing). Self-contained: owns its own booking
// form and bookings sheet, so the host screen only wires the two fixed callbacks and a refresh.
// The desk's only «Citar» (owner, 26-dic-2026): it books for the patient on screen. The desk always has
// one open, picked or not, so the menu NAMES them, and «Otro paciente» turns the same menu to
// forms that ask for one (in place: a side menu ran off a phone's screen).
export function BookMenu({
  center,
  date,
  patient,
  onBookService,
  onBookConsultation,
  onBooked,
}: {
  center: string | undefined
  date: string
  /** The patient on screen; null = none, every form asks for one. */
  patient: BookPatient | null
  onBookService: (patient: BookPatient | null) => void
  onBookConsultation: (patient: BookPatient | null) => void
  /** A desk-list booking was made, moved or cancelled — refresh whatever depends on it. */
  onBooked: () => void
}) {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  const { can } = useCan()
  const bookable = useBookableDeskLists(center)
  const [booking, setBooking] = React.useState<{ list: DeskListBookableItem; patient: BookPatient | null } | null>(null)
  const [viewing, setViewing] = React.useState<DeskListBookableItem | null>(null)
  // «Otro paciente» picked in this opening of the menu; the next opening starts on the patient again.
  const [other, setOther] = React.useState(false)
  const who = other ? null : patient
  const canBookLists = can("desk_lists.book") && bookable.items.length > 0
  const canCreate = can("citas.create")
  // The service form books with frontdesk.create, so whoever has only that one still gets its entry.
  const canBookService = canCreate || can("frontdesk.create")
  const labelOf = (key: string, slug: string) => (tRoot.has(key) ? tRoot(key) : slug)

  if (!canBookService && !canBookLists) return null

  return (
    <>
      <DropdownMenu onOpenChange={(open) => open && setOther(false)}>
        <DropdownMenuTrigger asChild>
          <Button>
            <HugeiconsIcon icon={Calendar03Icon} className="size-4" />
            {t("book")}
            <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={patient ? "w-72" : "w-56"}>
          {patient && (
            <>
              <DropdownMenuLabel className="pb-2">
                {t("bookPatient")}
                <span className="block text-sm font-medium break-words text-foreground">
                  {who ? who.name || "—" : t("bookOtherHint")}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
            </>
          )}
          {canBookService && (
            <DropdownMenuItem onSelect={() => onBookService(who)}>
              <ItemIcon icon={Activity01Icon} />
              {t("bookService")}
            </DropdownMenuItem>
          )}
          {canCreate && (
            <DropdownMenuItem onSelect={() => onBookConsultation(who)}>
              <ItemIcon icon={Stethoscope02Icon} />
              {t("bookConsultation")}
            </DropdownMenuItem>
          )}
          {canBookLists &&
            bookable.items.map((item) => (
              <DropdownMenuItem key={item.id} onSelect={() => setBooking({ list: item, patient: who })}>
                <ItemIcon icon={deskListIcon(item.icon)} />
                {labelOf(item.bookingLabelKey, item.slug)}
              </DropdownMenuItem>
            ))}
          {(patient || canBookLists) && <DropdownMenuSeparator />}
          {patient && (
            // One item that switches both ways, so the keyboard focus stays on it.
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault()
                setOther((v) => !v)
              }}
            >
              <ItemIcon icon={UserSwitchIcon} />
              <span className="min-w-0 break-words">{who ? t("bookOther") : t("bookFor", { name: patient.name || "—" })}</span>
            </DropdownMenuItem>
          )}
          {canBookLists &&
            bookable.items.map((item) => {
              // A list's label ("En lista para farmacia") is a status phrase that reads badly inside a
              // sentence, so a list can bring its own text here; one without it shows the label below.
              const own = `deskLists.viewBookingsOf.${item.slug}`
              return (
                <DropdownMenuItem key={item.id} onSelect={() => setViewing(item)}>
                  <ItemIcon icon={Calendar03Icon} />
                  {tRoot.has(own) ? (
                    tRoot(own)
                  ) : (
                    <span className="flex min-w-0 flex-col">
                      {tRoot("deskLists.viewBookings")}
                      <span className="text-xs text-muted-foreground">{labelOf(item.labelKey, item.slug)}</span>
                    </span>
                  )}
                </DropdownMenuItem>
              )
            })}
        </DropdownMenuContent>
      </DropdownMenu>

      {booking && (
        <DeskListBookingForm
          list={booking.list}
          patient={booking.patient ?? undefined}
          center={center}
          defaultDate={date}
          onClose={() => setBooking(null)}
          onBooked={() => {
            onBooked()
            setBooking(null)
          }}
        />
      )}
      {viewing && (
        <DeskListBookingsSheet list={viewing} center={center} onClose={() => setViewing(null)} onChanged={onBooked} />
      )}
    </>
  )
}

function ItemIcon({ icon }: { icon: IconSvgElement }) {
  return <HugeiconsIcon icon={icon} className="size-4 text-muted-foreground" />
}
