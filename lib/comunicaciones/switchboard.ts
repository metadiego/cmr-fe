// Pure helpers for "Desvío de la central" (cmr-be PR #981, handoff-control-desvio-central.md): the
// switchboard never gets touched directly from the cloud — every change is queued and an on-prem
// agent applies it, normally within 10-20s. These helpers decide what the screen shows while that's
// in flight, and never talk to the network themselves (tested in lib/, per repo rule 5).

import type {
  Switchboard,
  SwitchboardChange,
  SwitchboardChangeKind,
  SwitchboardLineState,
  SwitchboardRingGroupState,
} from "@/lib/api/callcenter-switchboards";

/** `stateReportedAt` older than this ⇒ "the office agent isn't responding" (handoff §state). */
const STALE_MINUTES = 3;
/** Past this, the dot goes from amber to red — the handoff only names 3 minutes for the warning text;
 *  this threshold is this screen's own judgment call for how long "amber" stays plausible. */
const DEAD_MINUTES = 15;

export function switchboardMinutesSince(iso: string, now: Date): number {
  return Math.max(0, (now.getTime() - new Date(iso).getTime()) / 60_000);
}

export function isSwitchboardStateStale(stateReportedAt: string | null, now: Date): boolean {
  if (!stateReportedAt) return true;
  return switchboardMinutesSince(stateReportedAt, now) > STALE_MINUTES;
}

export type SwitchboardAgentDot = "green" | "amber" | "red";

/** Green = fresh, amber = behind but still plausibly alive, red = no report at all or long dead. */
export function switchboardAgentDot(stateReportedAt: string | null, now: Date): SwitchboardAgentDot {
  if (!stateReportedAt) return "red";
  const minutes = switchboardMinutesSince(stateReportedAt, now);
  if (minutes <= STALE_MINUTES) return "green";
  if (minutes <= DEAD_MINUTES) return "amber";
  return "red";
}

/** A line's display name comes from the channel catalogue (`GET callcenter/channels`), matched by
 *  `number` — a switchboard line carries no name of its own. `null` when the number isn't in the
 *  catalogue yet; the caller falls back to the formatted raw number. */
export function switchboardLineLabelKey(
  number: string,
  channels: readonly { number: string; labelKey: string | null }[],
): string | null {
  return channels.find((c) => c.number === number)?.labelKey ?? null;
}

// A PBX line/ring-group report can arrive error-only (`{ lineId, number, inboundRoute, error }` or
// `{ ringGroup, error }` alone, no forward/seconds at all) when the central couldn't be read for it
// (28-dic-2026 crash fix, handoff §Corrección 28-dic 15:10). Both helpers below decide whether the
// rest of the report is actually usable, instead of the caller assuming `.forward.enabled` is there.

/** `liveLine` looks present but its own report is error-only (no `forward`) — treat as unavailable. */
export function switchboardLineUnavailable(liveLine: Pick<SwitchboardLineState, "forward"> | null): boolean {
  return !liveLine || !liveLine.forward;
}

/** Only render/use a ring group's seconds once the report actually included a number. */
export function switchboardRingGroupSeconds(
  ringGroupState: Pick<SwitchboardRingGroupState, "seconds"> | null,
): number | null {
  return ringGroupState && typeof ringGroupState.seconds === "number" ? ringGroupState.seconds : null;
}

/** A change still being applied by the office agent (not yet `done`/`failed`). */
export function switchboardChangeInFlight(change: Pick<SwitchboardChange, "status">): boolean {
  return change.status === "pending" || change.status === "taken";
}

function paramString(params: Record<string, unknown>, key: string): string | null {
  const v = params[key];
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : null;
}

/** Whether `change` (any kind/status) is about this specific line — used to show "Aplicando…" on the
 *  right card instead of a global spinner. */
export function switchboardChangeTargetsLine(
  change: Pick<SwitchboardChange, "kind" | "params">,
  lineId: string,
): boolean {
  const lineKinds: SwitchboardChangeKind[] = ["line_forward", "line_ring_group"];
  return lineKinds.includes(change.kind) && paramString(change.params, "lineId") === lineId;
}

/** Whether `change` is about this specific ring group (its seconds). */
export function switchboardChangeTargetsRingGroup(
  change: Pick<SwitchboardChange, "kind" | "params">,
  ringGroup: string,
): boolean {
  return change.kind === "ring_group_seconds" && paramString(change.params, "ringGroup") === ringGroup;
}

/** The most recent in-flight change (if any) matching `predicate` — "Aplicando…" shows for this one. */
export function switchboardPendingChange<T extends Pick<SwitchboardChange, "kind" | "params" | "status">>(
  changes: readonly T[],
  predicate: (c: T) => boolean,
): T | null {
  return changes.find((c) => switchboardChangeInFlight(c) && predicate(c)) ?? null;
}

/** A `done` change, OR a 3CX `failed` one whose `after.patchSent === true` (cmr-be PR #1005, update
 *  29-dic): the API sent the PATCH but couldn't re-read the result, so it may well be applied — "Deshacer"
 *  stays offered rather than stranding the central in an unknown state. Either way, not itself undone yet
 *  — `undoOf` on another entry marks which id it already reversed. */
export function switchboardUndoableChanges(
  changes: readonly Pick<SwitchboardChange, "id" | "status" | "undoOf" | "after">[],
): Set<string> {
  const undone = new Set(changes.map((c) => c.undoOf).filter((x): x is string => !!x));
  const out = new Set<string>();
  for (const c of changes) {
    if (undone.has(c.id)) continue;
    if (c.status === "done" || switchboardPatchSentUnverified(c)) out.add(c.id);
  }
  return out;
}

/** Whether a `failed` change still reached the 3CX (`after.patchSent === true`): it may be applied
 *  even though the API couldn't verify it — shown as "Aplicado sin verificar", not a plain failure. */
export function switchboardPatchSentUnverified(change: Pick<SwitchboardChange, "status" | "after">): boolean {
  return change.status === "failed" && asRecord(change.after)?.patchSent === true;
}

export type SwitchboardWeekDay = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const SWITCHBOARD_WEEK_DAYS: readonly SwitchboardWeekDay[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// Office hours (weekDays chips) and holidays (month picker) need translated day/month names, but this
// repo has no standalone weekday/month-name catalogue (rule 3b: dates follow the app's language, never
// the browser's) — so rather than inventing one, these return a UTC date landing on the right
// weekday/month and let the caller format it with the existing named `dayWeekdayOnly`/`monthShort`
// formats (i18n/formats.ts). Never a real moment: just a label generator. 2024-01-01 is a Monday.
export function switchboardWeekdayDate(code: SwitchboardWeekDay): Date {
  const offset = SWITCHBOARD_WEEK_DAYS.indexOf(code);
  return new Date(Date.UTC(2024, 0, 1 + offset, 12));
}

export function switchboardMonthDate(month: number): Date {
  return new Date(Date.UTC(2024, month - 1, 1, 12));
}

/** A displayable date for a holiday; `year` omitted ("every year") renders under an arbitrary year. */
export function switchboardHolidayDate(h: { month: number; day: number; year?: number | null }): Date {
  return new Date(Date.UTC(h.year ?? 2024, h.month - 1, h.day, 12));
}

/** Same as `switchboardHolidayDate`, but `null` instead of an unrenderable `Invalid Date` when
 *  `month`/`day` don't actually form one (28-dic-2026: a recurring "every year" holiday reported
 *  from production without them — never let `Intl`'s own "Invalid Date" text reach the screen). */
export function switchboardHolidayDateOrNull(h: { month: unknown; day: unknown; year?: number | null }): Date | null {
  const month = Number(h.month);
  const day = Number(h.day);
  if (!Number.isFinite(month) || !Number.isFinite(day)) return null;
  const d = new Date(Date.UTC(h.year ?? 2024, month - 1, day, 12));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Cosmetic only, never a guess: a PBX-reported name can be machine naming ("Piloto_Maripili",
 *  "Ano_Nuevo") — this swaps underscores for spaces so it reads as text, nothing more (no
 *  translation, no reconstructing accents). CLAUDE.md "data reads as text". */
export function switchboardHumanLabel(raw: string): string {
  return raw.replace(/_+/g, " ").trim();
}

/** A `before`/`after` value only renders when it's a plain scalar — never guess at rendering an
 *  arbitrary nested object (honest data, not a guess). */
export function switchboardChangeScalar(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return null;
}

/** Whether this is a cloud 3CX central (cmr-be PR #1005): the API applies a change and reports the
 *  result in the SAME response, never a `pending` wait for an on-prem agent. */
export function isThreeCxSwitchboard(board: Pick<Switchboard, "driver">): boolean {
  return board.driver === "threecx";
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

/** `line_ring_seconds`'s before/after (3CX only) carries the line's own report, not a scalar — pulls
 *  out just `ringSeconds` for the history line "Segundos: {before} → {after}". Null when the kind
 *  doesn't match or either side is missing the number (never half a comparison). */
export function switchboardRingSecondsDetail(
  change: Pick<SwitchboardChange, "kind" | "before" | "after">,
): { before: number; after: number } | null {
  if (change.kind !== "line_ring_seconds") return null;
  const before = asRecord(change.before)?.ringSeconds;
  const after = asRecord(change.after)?.ringSeconds;
  if (typeof before !== "number" || typeof after !== "number") return null;
  return { before, after };
}

/** `line_forward`'s before/after on a 3CX carries the full line report, not a scalar — pulls out just
 *  `forward.destination` for the history line "Destino: {before} → {after}". Null for an `agent`
 *  central's `line_forward` (its before/after is a plain scalar, handled by `switchboardChangeScalar`
 *  already) or when either side is missing the nested destination. */
export function switchboardForwardDestinationDetail(
  change: Pick<SwitchboardChange, "kind" | "before" | "after">,
): { before: string; after: string } | null {
  if (change.kind !== "line_forward") return null;
  const before = asRecord(asRecord(change.before)?.forward)?.destination;
  const after = asRecord(asRecord(change.after)?.forward)?.destination;
  if (typeof before !== "string" || typeof after !== "string") return null;
  return { before, after };
}
