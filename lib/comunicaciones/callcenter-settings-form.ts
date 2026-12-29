// Pure validation for the Call Center settings form (configuration/callcenter), mirroring the BE's
// own rules (handoff from cmr-be-76, cmr-be #718): a valid HH:MM pair with start before end, weekdays
// 1-7, and a lag threshold of 5-720 minutes. Catching this client-side means a mistake shows up next
// to the field that caused it, not as a raw 400 VALIDATION_ERROR after a round trip.

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidHHMM(v: string): boolean {
  return HHMM.test(v);
}

/** Minutes since midnight, for comparing two HH:MM strings. Assumes isValidHHMM already passed. */
function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function isValidDayRange(start: string, end: string): boolean {
  return isValidHHMM(start) && isValidHHMM(end) && toMinutes(start) < toMinutes(end);
}

export const WEEKDAYS: readonly { value: number; labelKey: string }[] = [
  { value: 1, labelKey: "monday" },
  { value: 2, labelKey: "tuesday" },
  { value: 3, labelKey: "wednesday" },
  { value: 4, labelKey: "thursday" },
  { value: 5, labelKey: "friday" },
  { value: 6, labelKey: "saturday" },
  { value: 7, labelKey: "sunday" },
];

export function isValidLagAlertMinutes(n: number): boolean {
  return Number.isInteger(n) && n >= 5 && n <= 720;
}

// cmr-be #891 (handoff-callcenter-rango-de-fechas-y-metricas.md §"Configuración"): 1..1000, default 10.
export function isValidMinCallsForRate(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 1000;
}

// cmr-be be#910: minutes after a call within which an appointment of the caller counts as booked by it,
// 1..120, default 10.
export function isValidBookingWindowMinutes(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 120;
}

// cmr-be PR #995 (handoff-colgaron-enseguida.md): "Colgó enseguida", 0..60 seconds, default 5.
export function isValidQuickHangupSeconds(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= 60;
}

// cmr-be PR #995: "Llama y cuelga", 2..20 repeats in a row, default 2.
export function isValidRepeatHangupMin(n: number): boolean {
  return Number.isInteger(n) && n >= 2 && n <= 20;
}

/**
 * «Who gets the "phone system silent" alert»: one center's staff, or nobody (`alertCenterId: null`).
 * A select cannot hold null or "", so «nobody» is this sentinel on screen and null on the wire.
 */
export const NO_ALERT_CENTER = "none";

export function alertCenterChoice(alertCenterId: string | null): string {
  return alertCenterId ?? NO_ALERT_CENTER;
}

export function alertCenterFromChoice(choice: string): string | null {
  return choice === NO_ALERT_CENTER ? null : choice;
}
