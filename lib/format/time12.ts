// "HH:mm" (or "HH:mm:ss") -> the clinic's 12-hour wall clock, "8:00 AM" / "2:30 PM" (owner,
// 03-dic-2026: the appointments flow confused patients and staff showing 24h). The BE keeps sending
// and receiving 24h — this only changes how a time is SHOWN.
//
// Same trick as components/ui/time-picker.tsx: a "HH:mm" string is not an instant, so the date is
// arbitrary (2000-01-01) and anchored in UTC — only the wall-clock digits matter, and pinning UTC is
// what keeps the viewer's own timezone from shifting them. format.dateTime(..., "wallClockTime")
// (i18n/formats.ts) then supplies the AM/PM marker already translated, never written out by hand.

import type { useFormatter } from "next-intl";

type Format = ReturnType<typeof useFormatter>;

const TIME = /^(\d{1,2}):(\d{2})/;

/** Pure: the UTC-anchored Date next-intl's "wallClockTime" format expects. Unparseable -> midnight. */
export function wallClockDate(time: string): Date {
  const m = time.match(TIME);
  const h = m ? Number(m[1]) : 0;
  const mi = m ? Number(m[2]) : 0;
  return new Date(Date.UTC(2000, 0, 1, h, mi));
}

/** "14:30" -> "2:30 PM" (or "2:30 p. m." in Spanish) — the one place every call site should format a time. */
export function formatTime12(format: Format, time: string): string {
  return format.dateTime(wallClockDate(time), "wallClockTime");
}
