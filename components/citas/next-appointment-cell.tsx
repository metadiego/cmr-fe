"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon } from "@hugeicons/core-free-icons";

import { parseDayUTC } from "@/lib/format/fecha";
import { ReturnVisitDialog } from "@/components/citas/return-visit-dialog";

// "Next appt" board column (render.kind = "nextAppointment"): the date, clickable. It opens the
// appointment dialog with the return shortcuts, to book the next appointment or change the one there is.
export function NextAppointmentCell({
  value,
  visitId,
  patientId,
  centroId,
  onChanged,
}: {
  value: unknown; // the column's date (YYYY-MM-DD) or null
  visitId: string; // the row's own appointment
  patientId?: string;
  centroId?: string;
  onChanged?: () => void;
}) {
  const t = useTranslations("nextAppointment");
  const format = useFormatter();
  const [open, setOpen] = React.useState(false);

  const current = typeof value === "string" && value ? value : null;
  const day = current ? parseDayUTC(current) : null;
  const label = day ? format.dateTime(day, "dayMonthYear") : (current ?? "—");

  if (!patientId) return <span className="whitespace-nowrap tabular-nums">{label}</span>;

  return (
    <>
      <button
        type="button"
        title={t("open")}
        onClick={() => setOpen(true)}
        className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 py-1 tabular-nums transition-colors hover:bg-primary/10 hover:text-primary"
      >
        <span>{label}</span>
        <HugeiconsIcon
          icon={Calendar03Icon}
          className="size-3.5 text-muted-foreground opacity-60 group-hover:text-primary group-hover:opacity-100"
        />
      </button>
      {open && (
        <ReturnVisitDialog
          visitId={visitId}
          patientId={patientId}
          centroId={centroId}
          onClose={() => setOpen(false)}
          onSaved={onChanged}
        />
      )}
    </>
  );
}
