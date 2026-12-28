"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SearchInput } from "@/components/kit/search-input";
import { Button } from "@/components/ui/button";
import { RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RescheduleDeskListBookingDialog } from "@/components/desk-lists/reschedule-desk-list-booking-dialog";
import { CancelDeskListBookingDialog } from "@/components/desk-lists/cancel-desk-list-booking-dialog";
import { useResource } from "@/hooks/use-resource";
import { parseDayUTC } from "@/lib/format/fecha";
import { listDeskListBookings, type DeskListBooking, type DeskListBookableItem } from "@/lib/api/desk-lists";

// «Citas de <lista>» (cmr-be #805, handoff §"FE, solo esto" 4): for when the patient calls — find a
// booking, reschedule or cancel it. From today forward; search is client-side over the small result
// set (same spirit as the board's own patient search, no extra round trip needed for this volume).
export function DeskListBookingsSheet({
  list,
  center,
  onClose,
  onChanged,
}: {
  list: DeskListBookableItem;
  center: string | undefined;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("deskLists");
  const tRoot = useTranslations();
  const format = useFormatter();
  const [query, setQuery] = React.useState("");
  const [rescheduling, setRescheduling] = React.useState<DeskListBooking | null>(null);
  const [cancelling, setCancelling] = React.useState<DeskListBooking | null>(null);
  const label = tRoot.has(list.bookingLabelKey) ? tRoot(list.bookingLabelKey) : list.slug;

  const res = useResource<DeskListBooking[]>(
    () => (center ? listDeskListBookings(list.slug, {}, center) : Promise.resolve([])),
    [list.slug, center],
  );
  const bookings = res.state.kind === "ok" ? res.state.data : [];
  const q = query.trim().toLowerCase();
  // `patient` is null on some cancelled bookings (verified live, 02-dic-2026) — a search never
  // crashes on one, it just can't match it by name/record.
  const filtered = q
    ? bookings.filter((b) => (b.patient?.name ?? "").toLowerCase().includes(q) || (b.patient?.medicalRecordNumber ?? "").toLowerCase().includes(q))
    : bookings;

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{t("bookingsTitle")}</SheetTitle>
          <SheetDescription>{label}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("bookingsSearchPlaceholder")}
            aria-label={t("bookingsSearchPlaceholder")}
          />
          {res.state.kind === "loading" ? (
            <LoadingPanel />
          ) : res.state.kind === "fail" ? (
            <ErrorState message={res.state.message} />
          ) : filtered.length === 0 ? (
            <EmptyState>{t("bookingsEmpty")}</EmptyState>
          ) : (
            <RecordTable
              head={
                <>
                  <Th>{t("bookingsPatient")}</Th>
                  <Th>{t("bookingsDay")}</Th>
                  <Th>{t("bookingsTime")}</Th>
                  <Th>{t("bookingsStatus")}</Th>
                  <Th />
                </>
              }
            >
              {filtered.map((b) => (
                <tr key={b.id}>
                  <Td>
                    <div className="font-medium">{b.patient?.name || "—"}</div>
                    {b.patient?.medicalRecordNumber && <div className="text-xs text-muted-foreground">#{b.patient.medicalRecordNumber}</div>}
                  </Td>
                  <Td>{format.dateTime(parseDayUTC(b.day) ?? new Date(b.day), "dayMonthYear")}</Td>
                  <Td>{b.time ?? "—"}</Td>
                  <Td>
                    <StatusBadge kind="deskListBooking" value={b.status} />
                  </Td>
                  <Td className="text-right">
                    {b.status === "booked" && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={t("menu")} title={t("menu")}>
                            <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setRescheduling(b)}>{t("bookingsReschedule")}</DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onSelect={() => setCancelling(b)}>
                            {t("cancelBooking")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </Td>
                </tr>
              ))}
            </RecordTable>
          )}
        </div>
      </SheetContent>

      {rescheduling && (
        <RescheduleDeskListBookingDialog
          booking={rescheduling}
          center={center}
          open
          onClose={() => setRescheduling(null)}
          onRescheduled={() => {
            res.refresh();
            onChanged();
          }}
        />
      )}
      {cancelling && (
        <CancelDeskListBookingDialog
          booking={cancelling}
          center={center}
          open
          onClose={() => setCancelling(null)}
          onCancelled={() => {
            res.refresh();
            onChanged();
          }}
        />
      )}
    </Sheet>
  );
}
