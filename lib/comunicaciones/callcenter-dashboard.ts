// Pure helpers for the Call Center dashboard (app/(app)/communications/callcenter/page.tsx).

export type CallcenterTab = "answered" | "missed" | "all" | "facebook" | "tv";

/** Maps a UI tab to the `calls` endpoint's own `tab`/`channel` query params. FB/TV are channel
 *  filters over "all", not their own `tab` value (handoff §2). */
export function callcenterTabParams(tab: CallcenterTab): { tab: "answered" | "missed" | "all"; channel?: string } {
  switch (tab) {
    case "answered":
      return { tab: "answered" };
    case "missed":
      return { tab: "missed" };
    case "facebook":
      return { tab: "all", channel: "facebook" };
    case "tv":
      return { tab: "all", channel: "tv" };
    default:
      return { tab: "all" };
  }
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// The 5 presets of the range picker (cmr-be #891, handoff-callcenter-rango-de-fechas-y-metricas.md
// §1) — replaces the old "today"/"week" pair, which only covered two of the owner's actual
// questions ("solo muestra información de HOY y no puedo obtener información de otros días").
export type QuickRangeKind = "today" | "yesterday" | "last7" | "thisMonth" | "lastMonth";
export const QUICK_RANGE_KINDS: readonly QuickRangeKind[] = ["today", "yesterday", "last7", "thisMonth", "lastMonth"];

/** Every quick preset as `{from, to}`, both inclusive ISO days, anchored on `now`. */
export function quickRange(kind: QuickRangeKind, now: Date): { from: string; to: string } {
  const to = isoDay(now);
  switch (kind) {
    case "today":
      return { from: to, to };
    case "yesterday": {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      return { from: isoDay(y), to: isoDay(y) };
    }
    case "last7": {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      return { from: isoDay(start), to };
    }
    case "thisMonth":
      return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to };
    case "lastMonth": {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: isoDay(start), to: isoDay(end) };
    }
  }
}

/** The `{from, to}` a range picker stands for: a preset resolved against `now`, or the two custom
 *  days as typed. Shared by every screen that mounts `CallcenterRangePicker`. */
export function resolveRange(
  kind: QuickRangeKind | "custom",
  customFrom: string,
  customTo: string,
  now: Date,
): { from: string; to: string } {
  return kind === "custom" ? { from: customFrom, to: customTo } : quickRange(kind, now);
}

/** How many days an inclusive range of ISO days covers. */
export function rangeDays(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

/** Seconds as "m:ss" for an average-duration stat (never negative, never NaN). */
export function formatMinSec(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

const CALL_TIMESTAMP_ZONE = "America/Puerto_Rico";

/** "Dom 13-12-2026 8:32pm" (es) / "Sun 12-13-2026 8:32pm" (en) — handoff
 *  perdidas-asignadas-modal-y-textos: short capitalized weekday, the date in each language's own
 *  day/month order (dd-mm es, mm-dd en), 12h time with am/pm glued on, always in the center's zone
 *  (today, every center is Puerto Rico). */
export function formatCallTimestamp(iso: string, locale: "es" | "en"): string {
  const d = new Date(iso);
  const weekday = new Intl.DateTimeFormat(locale === "es" ? "es-PR" : "en-US", { weekday: "short", timeZone: CALL_TIMESTAMP_ZONE })
    .format(d)
    .replace(".", "");
  const weekdayCap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  const dateParts = new Intl.DateTimeFormat("en-US", { timeZone: CALL_TIMESTAMP_ZONE, day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(d);
  const day = dateParts.find((p) => p.type === "day")?.value ?? "";
  const month = dateParts.find((p) => p.type === "month")?.value ?? "";
  const year = dateParts.find((p) => p.type === "year")?.value ?? "";
  const dateStr = locale === "es" ? `${day}-${month}-${year}` : `${month}-${day}-${year}`;
  const timeParts = new Intl.DateTimeFormat("en-US", { timeZone: CALL_TIMESTAMP_ZONE, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d);
  const hour = timeParts.find((p) => p.type === "hour")?.value ?? "";
  const minute = timeParts.find((p) => p.type === "minute")?.value ?? "";
  const ampm = (timeParts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase();
  return `${weekdayCap} ${dateStr} ${hour}:${minute}${ampm}`;
}

/** Whether a live-call-board row's last heartbeat is too old to trust (handoff §4: "nunca lo de hace
 *  una hora como si fuera de ahora"). Default threshold 5 minutes — a dead agent process, not a slow tick. */
export function isLiveRowStale(agentReportedAt: string, now: Date, staleAfterMinutes = 5): boolean {
  const ts = new Date(agentReportedAt).getTime();
  if (!Number.isFinite(ts)) return true;
  return now.getTime() - ts > staleAfterMinutes * 60_000;
}

export type LiveDirectionFilter = "all" | "entrante" | "saliente" | "interna";

/** Client-side lens over the live panel's own rows (handoff en-vivo-por-llamada) — never a server
 *  query, the panel already has every row. A row from the old per-extension feed carries no
 *  `direction` and only ever matches "all". */
export function filterLiveCalls<T extends { direction: string | null }>(calls: T[], filter: LiveDirectionFilter): T[] {
  if (filter === "all") return calls;
  return calls.filter((c) => c.direction === filter);
}

// Phase 3 (handoff-callcenter-devolver-y-grabaciones): the switchboard split is the main difference
// from the legacy screen — its KPIs count only the UCM (132, matching exactly); ours used to add the
// 3CX in by default (198). "all" keeps today's combined behaviour; "ucm-bayamon" is the new default.
// "vapi-marypili" (cmr-be #897 §1): Marypili is a selectable central too, alongside the two switchboards.
export type CallcenterPbx = "ucm-bayamon" | "3cx" | "vapi-marypili" | "all";

/** The `pbx` query param for a selector choice — "all" means "omit it" (today's combined read). */
export function pbxParam(selection: CallcenterPbx): string | undefined {
  return selection === "all" ? undefined : selection;
}

type CallbackCall = { from: string | null; toNumber: string | null; direction: string | null; status: string };

/** The patient's own number for "Devolver" — the BE's own split (confirmed by the BE peer, 27-nov):
 *  on a "saliente" call `from` is OUR extension (we placed it), so the outside party is `toNumber`;
 *  every other direction has it in `from`. Null when the call has no outside number at all (e.g. "interna"). */
export function callbackNumberOf(call: CallbackCall): string | null {
  if (call.direction === "interna") return null;
  const n = call.direction === "saliente" ? call.toNumber : call.from;
  return n?.trim() ? n : null;
}

/** Whether "Devolver" makes sense for a call: it needs an outside number (never an "interna" call),
 *  and a completed outbound call ("saliente" + contestada) needs no callback — we already talked to
 *  them. A MISSED outbound call ("saliente" + not contestada) is exactly "they didn't pick up," so it
 *  gets the button too (BE peer, 27-nov): the BE dials `toNumber`, the number that was called.
 *  cmr-be #897 §2 narrowed `direction` to entrante|saliente|interna — the old "facebook"/"marypili"
 *  pseudo-directions this used to list separately now simply report "entrante" (their own identity
 *  moved to the channel/line/journey dimensions), so the three-way branch below collapses to one. */
export function canCallBack(call: CallbackCall): boolean {
  if (!callbackNumberOf(call)) return false;
  if (call.direction === "saliente") return call.status !== "contestada";
  return call.direction === "entrante";
}

/** A line's display label (cmr-be #897 §1/§2): the BE's own `labelKey`, translated, when it resolves;
 *  otherwise the raw line formatted as a phone number — never raw digits, never invented text. The
 *  screen "pinta lo que venga," so an unmapped labelKey is expected, not an error. */
const LITERAL_LINE_KEYS: Record<string, string> = {
  unknown: "callcenter.line.unknown",
  internal: "callcenter.line.internal",
};

export function lineLabel(line: { line: string | null; labelKey: string | null }, hasKey: (key: string) => boolean, translate: (key: string) => string): string {
  if (line.labelKey && hasKey(line.labelKey)) return translate(line.labelKey);
  if (!line.line) return "—";
  // The BE's catch-all lines carry no labelKey: name them in the user's language, never as raw English.
  const fallbackKey = LITERAL_LINE_KEYS[line.line];
  if (fallbackKey && hasKey(fallbackKey)) return translate(fallbackKey);
  return formatLineNumber(line.line);
}

/** 10 digits → "787-705-2222"; the literal `unknown`/`internal` lines, or anything else non-numeric,
 *  pass through unchanged (a caller with a `labelKey` catches those before falling back here). */
export function formatLineNumber(line: string): string {
  if (!/^\d{10}$/.test(line)) return line;
  return `${line.slice(0, 3)}-${line.slice(3, 6)}-${line.slice(6)}`;
}

/** Each channel's CURRENT catalogue `labelKey` (cmr-be's own `call_channels`), keyed by `channel`
 *  (e.g. "tv" → "callcenter.channel.promoFutura"). A call record only ever carries the raw `channel`
 *  value, which the BE keeps stable even when the line behind it is renamed (handoff
 *  handoff-canal-promo-futura.md: 787-710-2800 stayed `channel: "tv"` after its labelKey moved from
 *  `callcenter.channel.tv` to `callcenter.channel.promoFutura`) — so a key built by interpolating the
 *  raw channel (`` `callcenter.channel.${channel}` ``) silently freezes on the OLD name. Resolve
 *  through this map instead of interpolating. */
export function channelLabelKeyMap(channels: readonly { channel: string; labelKey: string | null }[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const c of channels) if (c.labelKey) map.set(c.channel, c.labelKey);
  return map;
}

/** The label key for a call's `channel`: the catalogue's current one when known, else the historical
 *  `callcenter.channel.<channel>` guess (same fallback this code used before the catalogue existed —
 *  keeps working offline or while the channels list is still loading). */
export function channelLabelKey(channel: string, map: Map<string, string> | null): string {
  return map?.get(channel) ?? `callcenter.channel.${channel}`;
}

/** The "Perdidas asignadas" bubble's own count (cmr-be #900): her own pending items when she has any;
 *  otherwise the team-wide pending total. A manager with no personal assignments always has `mine ===
 *  0` — showing a bare 0 there would read as "nothing to do" when the team may have hundreds pending. */
export function missedAssignedBadgeCount(summary: { mine: number; pending: number }): number {
  return summary.mine > 0 ? summary.mine : summary.pending;
}

// cmr-be #979, handoff-perdidas-no-interesado.md §1: "No interesado" fires on a pending row AND on
// one the operator's own outbound call already closed (done/called_back/got_through) — not on
// contacted/booked (already past that point) nor on not_interested itself (already marked).
const NOT_INTERESTED_ELIGIBLE_STATUSES = new Set(["pending", "done", "called_back", "got_through"]);

export function canMarkNotInterested(status: string): boolean {
  return NOT_INTERESTED_ELIGIBLE_STATUSES.has(status);
}

// cmr-be #902, handoff-callcenter-perdidas-bitacora.md: the per-row event timeline plus the
// manager-only funnel built on top of the assignment above.

/** Minutes as "Xh Ymin" (h omitted under 60) — the funnel's "time to first call" arrives in MINUTES,
 *  unlike `formatMinSec`'s seconds, so it needs its own shape rather than a unit coercion. `null`
 *  (nothing to measure yet) is a muted "—", never a guessed duration. */
export function formatHoursMinutes(totalMinutes: number | null): string {
  if (totalMinutes == null || !Number.isFinite(totalMinutes)) return "—";
  const m = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}min` : `${rem}min`;
}

/** A funnel step's percentage of the FIRST step (handoff: "% del primero", not of the step before it).
 *  `null` with nothing assigned yet — never a divide-by-zero 0%/100%. */
export function funnelStepPercent(count: number, firstStepCount: number): number | null {
  if (firstStepCount <= 0) return null;
  return Math.round((count / firstStepCount) * 100);
}

/** An `undone` event points at an earlier event in the SAME array via `sourceRef === undoesSourceRef`
 *  (handoff: "El evento deshecho ... se pinta tachado"). Returns the ids of the events to strike through. */
export function undoneEventIds(events: { id: string; sourceRef: string | null; undoesSourceRef: string | null }[]): Set<string> {
  const struck = new Set<string>();
  for (const e of events) {
    if (!e.undoesSourceRef) continue;
    const target = events.find((o) => o.sourceRef === e.undoesSourceRef);
    if (target) struck.add(target.id);
  }
  return struck;
}

/** A `rates.*`/`shareOfAssigned` value from the supervision dashboard (cmr-be #915): the BE already
 *  rounds to 1 decimal and sends `null` with no denominator — this only decides the display string,
 *  never a 0% that would be read as "zero" instead of "no data yet". */
export function formatRatePercent(rate: number | null): string {
  return rate == null ? "—" : `${rate}%`;
}

/** The `total` row's shape the supervision summary paragraph reads from — a narrow slice of
 *  `MissedAssignedSupervisionRow`, named here so this module stays independent of the API client. */
export interface SupervisionSummaryTotal {
  assigned: number;
  calledBack: number;
  calledBackByAssignee: number;
  calledBackByOther: number;
  calledBackByUnknown: number;
  answered: number;
  registered: number;
  booked: number;
  attended: number;
  untouched: number;
  expired: number;
  rates: { calledBack: number | null; answered: number | null; booked: number | null };
}

/** Named values for the `callcenter.supervision.summary` message (owner feedback, handoff-
 *  perdidas-supervision-pantalla-completa.md addendum): a plain-language narration of the range's
 *  `total` row — assigned → called back (with who) → booked — built from the SAME fields already
 *  feeding the KPI cards, never a separate count. The range itself (`rangeLabel`) is formatted by the
 *  caller through its own two i18n keys (same-day vs a span), not here: keeping a literal "El"/"Entre"
 *  inside an ICU `select` case trips the naive placeholder-parity scanner in
 *  `lib/i18n/messages-parity.test.ts` (it treats the word right after a case's `{` as a placeholder). */
export function supervisionSummaryValues(total: SupervisionSummaryTotal): Record<string, string | number> {
  return {
    assigned: total.assigned,
    calledBack: total.calledBack,
    calledBackRate: formatRatePercent(total.rates.calledBack),
    calledBackByAssignee: total.calledBackByAssignee,
    calledBackByOther: total.calledBackByOther,
    calledBackByUnknown: total.calledBackByUnknown,
    answered: total.answered,
    answeredRate: formatRatePercent(total.rates.answered),
    registered: total.registered,
    booked: total.booked,
    bookedRate: formatRatePercent(total.rates.booked),
    attended: total.attended,
    untouchedExpired: total.untouched + total.expired,
  };
}

// "Colgó enseguida" / "Llama y cuelga" (cmr-be PR #995, handoff-colgaron-enseguida.md): shared by the
// two missed-call lists AND the Marypili daily report, so all three render the exact same badge.

export type HangupPattern = "quick_hangup" | "repeat_quick_hangup";

/** `repeat_quick_hangup` is the pattern worth flagging red (someone keeps calling and hanging up); a
 *  single quick hangup is informational only. `null`/`undefined` → no badge (caller renders nothing). */
export function hangupBadgeVariant(pattern: HangupPattern | null | undefined): "destructive" | "outline" | null {
  if (pattern === "repeat_quick_hangup") return "destructive";
  if (pattern === "quick_hangup") return "outline";
  return null;
}

/** Puts `repeat_quick_hangup` rows first (stable otherwise) — the "see these first" sort the handoff
 *  asks for in both missed-call lists. */
export function sortHangupFirst<T extends { hangupPattern?: HangupPattern | null }>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aFirst = a.item.hangupPattern === "repeat_quick_hangup" ? 0 : 1;
      const bFirst = b.item.hangupPattern === "repeat_quick_hangup" ? 0 : 1;
      return aFirst !== bFirst ? aFirst - bFirst : a.index - b.index;
    })
    .map(({ item }) => item);
}

const FUNNEL_BACKLOG_DAY = "2026-12-14";

/** The funnel's fixed backlog notice (handoff: "El 14-dic se asignó de golpe el atraso de 30 días"):
 *  true whenever the selected [from, to] range (inclusive ISO days) includes that one date. */
export function funnelRangeIncludesBacklogDay(from: string, to: string): boolean {
  return from <= FUNNEL_BACKLOG_DAY && FUNNEL_BACKLOG_DAY <= to;
}
