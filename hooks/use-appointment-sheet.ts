"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";

import { useSheetItems } from "@/hooks/use-sheet-items";
import { buildAppointmentSheetHtml } from "@/lib/agenda/booking/appointment-sheet";
import type { BookingResult, BookingResultItem } from "@/lib/agenda/booking/booking-result";
import { getSelfCheckInIdentifier } from "@/lib/api/self-check-in";
import { parseDayUTC } from "@/lib/format/fecha";
import { formatTime12 } from "@/lib/format/time12";
import { formatPhone } from "@/lib/patients/phone-list";

// The patient-facing appointment sheet as a full HTML document: the one thing printed, whether it is
// printed straight after a booking (booking-result-dialog.tsx) or previewed first
// (appointment-print-dialog.tsx). Every string is translated and formatted here.

/** The black-and-white house logo: the sheet goes to the front desks' mono printers. */
const PRINT_LOGO = "/img/logo_cmr_bw.png";

type From = NonNullable<BookingResultItem["from"]>;

/** "Antes: mar, 24 nov · 9:00" (or the date alone when the old appointment had no time). */
export function useMovedFromText(): (from: From) => string {
  const t = useTranslations("appointmentsBooking.result");
  const format = useFormatter();
  return (from) => {
    const d = parseDayUTC(from.date);
    const date = d ? format.dateTime(d, "dayWeekdayShort") : from.date;
    return from.time ? t("movedFrom", { date, time: formatTime12(format, from.time) }) : t("movedFromDate", { date });
  };
}

/** A function that answers the sheet's HTML. Its reads start with the dialog, so it rarely waits. */
export function useAppointmentSheet(result: BookingResult): () => Promise<string> {
  const t = useTranslations("appointmentsBooking.result");
  const tSci = useTranslations("selfCheckIn");
  const format = useFormatter();
  const locale = useLocale();
  const movedFromText = useMovedFromText();
  const sheetItems = useSheetItems(result);
  const { patient, center } = result;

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

  return async () => {
    const [items, hint] = await Promise.all([sheetItems(), selfCheckInHint()]);
    return buildAppointmentSheetHtml({
      lang: locale,
      logoUrl: `${window.location.origin}${PRINT_LOGO}`,
      center: { ...center, phone: formatPhone(center.phone) ?? center.phone },
      heading: t("printHeading"),
      patientName: patient.name,
      record: patient.record ? t("recordTag", { n: patient.record }) : null,
      selfCheckInHint: hint,
      rows: items.map((i) => {
        const d = parseDayUTC(i.date);
        return {
          weekday: d ? format.dateTime(d, "weekdayLong") : "",
          day: d ? String(d.getUTCDate()) : "",
          month: d ? format.dateTime(d, "monthShort") : "",
          monthTitle: d ? format.dateTime(d, "monthYear") : null,
          dateLong: d ? format.dateTime(d, "dayWeekdayLong") : i.date,
          time: i.time ? formatTime12(format, i.time) : "",
          service: i.typeName,
          doctor: i.kind === "medical" ? (i.doctor ?? null) : null,
          movedFrom: i.from ? movedFromText(i.from) : null,
        };
      }),
      callUs: center.phone ? t("printCallUs", { phone: formatPhone(center.phone)! }) : null,
      printedOn: t("printPrintedOn", { date: format.dateTime(new Date(), "dateAndTime") }),
    });
  };
}
