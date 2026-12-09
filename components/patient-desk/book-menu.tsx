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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

// «Citar» toolbar menu (patient-desk.tsx): the two fixed médicos/servicios entries, plus one «Citar
// <label>» / «Citas de <label>» pair per cmr-be #805 bookable desk list for this center — data-driven
// (an empty `bookable` list, e.g. Bayamón today, adds nothing). Self-contained: owns its own booking
// form and bookings sheet, so the host screen only wires the two fixed callbacks and a refresh.
export function BookMenu({
  center,
  date,
  onBookService,
  onBookConsultation,
  onBooked,
}: {
  center: string | undefined
  date: string
  onBookService: () => void
  onBookConsultation: () => void
  /** A desk-list booking was made, moved or cancelled — refresh whatever depends on it. */
  onBooked: () => void
}) {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  const { can } = useCan()
  const bookable = useBookableDeskLists(center)
  const [booking, setBooking] = React.useState<DeskListBookableItem | null>(null)
  const [viewing, setViewing] = React.useState<DeskListBookableItem | null>(null)
  const canBookLists = can("desk_lists.book") && bookable.items.length > 0
  const canCreate = can("citas.create")

  if (!canCreate && !canBookLists) return null

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>
            <HugeiconsIcon icon={Calendar03Icon} className="size-4" />
            {t("book")}
            <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canCreate && (
            <>
              <DropdownMenuItem onSelect={onBookService}>{t("bookService")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={onBookConsultation}>{t("bookConsultation")}</DropdownMenuItem>
            </>
          )}
          {canBookLists &&
            bookable.items.map((item) => {
              const label = tRoot.has(item.bookingLabelKey) ? tRoot(item.bookingLabelKey) : item.slug
              const listLabel = tRoot.has(item.labelKey) ? tRoot(item.labelKey) : item.slug
              return (
                <React.Fragment key={item.id}>
                  <DropdownMenuItem onSelect={() => setBooking(item)}>{label}</DropdownMenuItem>
                  {/* listLabel (e.g. "En lista para farmacia") is a status phrase, not a noun — it
                      reads badly spliced into a sentence ("Citas de En lista para farmacia"), so it
                      goes underneath as a caption instead of inside deskLists.viewBookings's text. */}
                  <DropdownMenuItem onSelect={() => setViewing(item)} className="flex-col items-start gap-0">
                    <span>{tRoot("deskLists.viewBookings")}</span>
                    <span className="text-xs text-muted-foreground">{listLabel}</span>
                  </DropdownMenuItem>
                </React.Fragment>
              )
            })}
        </DropdownMenuContent>
      </DropdownMenu>

      {booking && (
        <DeskListBookingForm
          list={booking}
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
