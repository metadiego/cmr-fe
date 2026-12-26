"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, Calendar03Icon } from "@hugeicons/core-free-icons"

import { useCan } from "@/hooks/use-can"
import { useBookableDeskLists } from "@/hooks/use-bookable-desk-lists"
import { DeskListBookingForm } from "@/components/desk-lists/desk-list-booking-form"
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
        <DropdownMenuContent align="end" className={patient ? "w-64" : undefined}>
          {patient && (
            <DropdownMenuLabel className="text-sm break-words text-foreground">
              {who ? t("bookFor", { name: who.name || "—" }) : t("bookForOther")}
            </DropdownMenuLabel>
          )}
          {canBookService && <DropdownMenuItem onSelect={() => onBookService(who)}>{t("bookService")}</DropdownMenuItem>}
          {canCreate && <DropdownMenuItem onSelect={() => onBookConsultation(who)}>{t("bookConsultation")}</DropdownMenuItem>}
          {canBookLists &&
            bookable.items.map((item) => (
              <DropdownMenuItem key={item.id} onSelect={() => setBooking({ list: item, patient: who })}>
                {labelOf(item.bookingLabelKey, item.slug)}
              </DropdownMenuItem>
            ))}
          {patient && (
            <>
              <DropdownMenuSeparator />
              {/* One item that switches both ways, so the keyboard focus stays on it. */}
              <DropdownMenuItem
                className="break-words text-muted-foreground"
                onSelect={(e) => {
                  e.preventDefault()
                  setOther((v) => !v)
                }}
              >
                {who ? t("bookOther") : t("bookFor", { name: patient.name || "—" })}
              </DropdownMenuItem>
            </>
          )}
          {canBookLists && <DropdownMenuSeparator />}
          {canBookLists &&
            bookable.items.map((item) => (
              // The list's label (e.g. "En lista para farmacia") is a status phrase, not a noun — it
              // reads badly spliced into a sentence ("Citas de En lista para farmacia"), so it goes
              // underneath as a caption instead of inside deskLists.viewBookings's text.
              <DropdownMenuItem key={item.id} onSelect={() => setViewing(item)} className="flex-col items-start gap-0">
                <span>{tRoot("deskLists.viewBookings")}</span>
                <span className="text-xs text-muted-foreground">{labelOf(item.labelKey, item.slug)}</span>
              </DropdownMenuItem>
            ))}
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
