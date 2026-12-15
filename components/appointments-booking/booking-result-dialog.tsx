"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, CheckmarkCircle02Icon, Stethoscope02Icon } from "@hugeicons/core-free-icons";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormFooter } from "@/components/kit/form-footer";
import { parseDayUTC } from "@/lib/format/fecha";
import { formatTime12 } from "@/lib/format/time12";
import { buildAppointmentSheetHtml } from "@/lib/agenda/booking/appointment-sheet";
import { useSheetItems } from "@/hooks/use-sheet-items";
import type { BookingResult, BookingResultItem } from "@/lib/agenda/booking/booking-result";
import { getSelfCheckInIdentifier } from "@/lib/api/self-check-in";
import { SendScheduleSmsButton } from "./send-schedule-sms-button";
import { DateTile } from "./date-tile";
import { formatPhone } from "@/lib/patients/phone-list";

type Format = ReturnType<typeof useFormatter>;

function formatDay(format: Format, iso: string): string {
  const d = parseDayUTC(iso);
  return d ? format.dateTime(d, "dayWeekdayShort") : iso;
}

/** "Antes: mar, 24 nov · 9:00" (or the date alone when the old appointment had no time). */
function movedFromText(t: ReturnType<typeof useTranslations>, format: Format, from: NonNullable<BookingResultItem["from"]>) {
  return from.time
    ? t("movedFrom", { date: formatDay(format, from.date), time: formatTime12(format, from.time) })
    : t("movedFromDate", { date: formatDay(format, from.date) });
}

function ItemCard({ item }: { item: BookingResultItem }) {
  const t = useTranslations("appointmentsBooking.result");
  const format = useFormatter();
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <DateTile iso={item.date} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-base font-semibold tabular-nums">{formatTime12(format, item.time)}</span>
          <span className="truncate text-sm">{item.typeName}</span>
        </div>
        {item.kind === "medical" && item.doctor && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <HugeiconsIcon icon={Stethoscope02Icon} className="size-3.5" />
            <span className="truncate">{item.doctor}</span>
          </div>
        )}
        {item.from && (
          <div className="text-xs text-muted-foreground tabular-nums line-through">{movedFromText(t, format, item.from)}</div>
        )}
      </div>
    </li>
  );
}

/** The black-and-white house logo: the sheet goes to the front desks' mono printers. */
const PRINT_LOGO = "/img/logo_cmr_bw.png";

/** The patient-facing sheet as a full HTML document, every string translated and formatted here. */
function sheetHtml(
  result: BookingResult,
  items: BookingResultItem[],
  t: ReturnType<typeof useTranslations>,
  format: Format,
  locale: string,
  selfCheckInHint: string | null,
): string {
  const { patient, center } = result;
  return buildAppointmentSheetHtml({
    lang: locale,
    logoUrl: `${window.location.origin}${PRINT_LOGO}`,
    center,
    heading: t("printHeading"),
    patientName: patient.name,
    record: patient.record ? t("recordTag", { n: patient.record }) : null,
    selfCheckInHint,
    rows: items.map((i) => {
      const d = parseDayUTC(i.date);
      return {
        weekday: d ? format.dateTime(d, "dayWeekdayOnly") : "",
        day: d ? String(d.getUTCDate()) : "",
        month: d ? format.dateTime(d, "monthShort") : "",
        dateLong: d ? format.dateTime(d, "dayWeekdayLong") : i.date,
        time: i.time ? formatTime12(format, i.time) : "",
        service: i.typeName,
        doctor: i.kind === "medical" ? (i.doctor ?? null) : null,
        movedFrom: i.from ? movedFromText(t, format, i.from) : null,
      };
    }),
    callUs: center.phone ? t("printCallUs", { phone: formatPhone(center.phone)! }) : null,
    printedOn: t("printPrintedOn", { date: format.dateTime(new Date(), "dateAndTime") }),
  });
}

/**
 * What a booking or a move produced: a confirmation header, one card per appointment (date tile, time,
 * service, doctor; a moved one shows the old date struck through), what was skipped and why, and the
 * BE's warnings. «Imprimir» prints the patient-facing sheet, which also lists the patient's other
 * appointments on those days (hooks/use-sheet-items.ts); «Cerrar» closes.
 */
export function BookingResultDialog({ result, onClose }: { result: BookingResult; onClose: () => void }) {
  const t = useTranslations("appointmentsBooking.result");
  const tSci = useTranslations("selfCheckIn");
  const format = useFormatter();
  const { patient, center } = result;
  const n = result.items.length;
  const locale = useLocale();
  const sheetItems = useSheetItems(result);
  // Short reminder on the printed sheet when the center has self check-in on (handoff
  // hoja-de-citas-auto-registro) — 404 (off) or any other failure just means no hint, never a
  // blocked print.
  const selfCheckInHint = async (): Promise<string | null> => {
    if (!center.id) return null;
    try {
      const { identifier } = await getSelfCheckInIdentifier(center.id);
      if (identifier === "phone") return tSci("sheetHint.phone");
      return patient.record ? tSci("sheetHint.record", { record: patient.record }) : null;
    } catch {
      return null;
    }
  };
  const print = async () => {
    // Opened before the await: a window opened after one is blocked as a popup.
    const w = window.open("", "_blank", "width=900,height=1100");
    if (!w) return; // popup blocked
    const [items, hint] = await Promise.all([sheetItems(), selfCheckInHint()]);
    if (w.closed) return;
    w.document.write(sheetHtml(result, items, t, format, locale, hint));
    w.document.close();
    w.focus();
    // Wait for the logo so it is on the page, not a blank box.
    const imgs = Array.from(w.document.images ?? []);
    if (imgs.every((i) => i.complete)) w.print();
    else
      Promise.all(imgs.map((i) => new Promise((r) => ((i.onload = r), (i.onerror = r))))).then(() => w.print());
  };
  const title =
    result.mode === "moved" ? t("movedTitle") : result.mode === "upcoming" ? t("upcomingTitle", { n }) : t("bookedCount", { n });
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
            {result.items.map((i) => (
              <ItemCard key={`${i.date}|${i.time}|${i.typeName}`} item={i} />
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
