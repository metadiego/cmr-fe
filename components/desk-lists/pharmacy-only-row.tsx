"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";

import { Tooltip } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { CancelDeskListBookingDialog } from "@/components/desk-lists/cancel-desk-list-booking-dialog";
import { deskListIcon, deskListColorClass } from "@/components/desk-lists/registry";
import type { DeskListPatientEntry } from "@/lib/api/desk-lists";
import type { DeskListView } from "@/hooks/use-desk-lists-today";
import { cn } from "@/lib/utils";

// A desk-list entry with NO board row (cmr-be #805: `inClinic: false` — a pharmacy-only booking, no
// consult or therapy today). Painted after the board's own rows in the patient list, dashed to read
// as "not actually present", with its own cancel action when it came from a booking.
export function PharmacyOnlyRow({
  entry,
  list,
  center,
  onCancelled,
}: {
  entry: DeskListPatientEntry;
  list: DeskListView;
  center: string | undefined;
  onCancelled: () => void;
}) {
  const t = useTranslations();
  const [cancelling, setCancelling] = React.useState(false);
  const label = t.has(list.labelKey) ? t(list.labelKey) : list.slug;
  const tooltip = entry.source === "booking" ? t("deskLists.bookedTooltip", { label }) : t("deskLists.onlyTooltip", { label });

  return (
    <li>
      <div className="w-full rounded-md border border-dashed border-muted-foreground/30 px-3 py-2">
        <Tooltip content={t("deskLists.onlyTooltip", { label })}>
          <div className="flex items-center gap-1.5">
            <HugeiconsIcon icon={deskListIcon(list.icon)} className={cn("size-3.5 shrink-0", deskListColorClass(list.color))} />
            <span className="truncate text-sm font-medium">{entry.patient.name || "—"}</span>
            {entry.patient.medicalRecordNumber && (
              <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">#{entry.patient.medicalRecordNumber}</span>
            )}
          </div>
        </Tooltip>
        {entry.bookingId && (
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-muted-foreground">{tooltip}</span>
            <Button variant="ghost" size="xs" className="shrink-0" onClick={() => setCancelling(true)}>
              {t("deskLists.cancelBooking", { label })}
            </Button>
          </div>
        )}
      </div>
      {cancelling && entry.bookingId && (
        <CancelDeskListBookingDialog
          booking={{ id: entry.bookingId, patient: entry.patient }}
          center={center}
          label={label}
          open
          onClose={() => setCancelling(false)}
          onCancelled={() => {
            setCancelling(false);
            onCancelled();
          }}
        />
      )}
    </li>
  );
}
