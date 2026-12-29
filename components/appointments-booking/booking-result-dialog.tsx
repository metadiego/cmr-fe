"use client";

import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, CheckmarkCircle02Icon, Stethoscope02Icon } from "@hugeicons/core-free-icons";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormFooter } from "@/components/kit/form-footer";
import { parseDayUTC } from "@/lib/format/fecha";
import { formatTime12 } from "@/lib/format/time12";
import { useAppointmentSheet, useMovedFromText } from "@/hooks/use-appointment-sheet";
import { groupByDate } from "@/lib/agenda/booking/patient-appointments";
import type { BookingResult, BookingResultItem } from "@/lib/agenda/booking/booking-result";
import { SendScheduleSmsButton } from "./send-schedule-sms-button";
import { DateTile } from "./date-tile";

type Format = ReturnType<typeof useFormatter>;

function formatDay(format: Format, iso: string): string {
  const d = parseDayUTC(iso);
  return d ? format.dateTime(d, "dayWeekdayShort") : iso;
}

/** One day: its date once, then each of its appointments. */
function DayCard({ date, items }: { date: string; items: BookingResultItem[] }) {
  const format = useFormatter();
  const movedFromText = useMovedFromText();
  return (
    <li className="flex items-start gap-3 px-3 py-2.5">
      <DateTile iso={date} />
      <ul className="min-w-0 flex-1 space-y-1.5 self-center">
        {items.map((item) => (
          <li key={`${item.time}|${item.typeName}`}>
            <div className="flex items-baseline gap-2">
              <span className="w-24 shrink-0 text-base font-semibold tabular-nums">{formatTime12(format, item.time)}</span>
              <span className="min-w-0 text-sm">{item.typeName}</span>
            </div>
            {item.kind === "medical" && item.doctor && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <HugeiconsIcon icon={Stethoscope02Icon} className="size-3.5" />
                <span className="truncate">{item.doctor}</span>
              </div>
            )}
            {item.from && (
              <div className="text-xs text-muted-foreground tabular-nums line-through">{movedFromText(item.from)}</div>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

/**
 * What a booking or a move produced: a confirmation header, one card per day (date tile, then each time,
 * service and doctor; a moved one shows the old date struck through), what was skipped and why, and the
 * BE's warnings. «Imprimir» prints the patient-facing sheet, which also lists the patient's other
 * appointments on those days (hooks/use-sheet-items.ts); «Cerrar» closes.
 * «Imprimir citas» has nothing to confirm: it opens the sheet's preview (appointment-print-dialog.tsx).
 */
export function BookingResultDialog({ result, onClose }: { result: BookingResult; onClose: () => void }) {
  const t = useTranslations("appointmentsBooking.result");
  const format = useFormatter();
  const { patient, center } = result;
  const n = result.items.length;
  const sheet = useAppointmentSheet(result);
  const print = async () => {
    // Opened before the await: a window opened after one is blocked as a popup.
    const w = window.open("", "_blank", "width=900,height=1100");
    if (!w) return; // popup blocked
    const html = await sheet();
    if (w.closed) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    // Wait for the logo so it is on the page, not a blank box.
    const imgs = Array.from(w.document.images ?? []);
    if (imgs.every((i) => i.complete)) w.print();
    else
      Promise.all(imgs.map((i) => new Promise((r) => ((i.onload = r), (i.onerror = r))))).then(() => w.print());
  };
  const title = result.mode === "moved" ? t("movedTitle") : t("bookedCount", { n });
  const notes = [
    ...result.skipped.map((s) => ({ key: `s|${s.date}|${s.reason}`, text: `${formatDay(format, s.date)}: ${s.reason}` })),
    ...result.warnings.map((w) => ({ key: `w|${w}`, text: w })),
  ];

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90dvh] flex-col gap-4 sm:max-w-lg">
        <div className="flex items-start gap-3 pr-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success/15 text-success-foreground">
            <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-6" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-lg">{title}</DialogTitle>
            <DialogDescription className="truncate">
              <span className="font-medium text-foreground">{patient.name}</span>
              {patient.record && <> · {t("recordTag", { n: patient.record })}</>}
              {center.name && <> · {center.name}</>}
            </DialogDescription>
          </div>
        </div>

        <div className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1">
          <ul className="divide-y rounded-xl border bg-card">
            {groupByDate(result.items).map((d) => (
              <DayCard key={d.date} date={d.date} items={d.items} />
            ))}
          </ul>

          {notes.length > 0 && (
            <div className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
              <div className="min-w-0 space-y-1">
                {result.skipped.length > 0 && <p className="font-medium">{t("skippedTitle")}</p>}
                <ul className="space-y-0.5 text-muted-foreground">
                  {notes.map((x) => (
                    <li key={x.key} className="tabular-nums">
                      {x.text}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        <FormFooter
          primary={{ label: t("print"), onClick: print }}
          onCancel={onClose}
          cancelLabel={t("close")}
          extra={<SendScheduleSmsButton result={result} centerId={center.id} />}
        />

      </DialogContent>
    </Dialog>
  );
}
