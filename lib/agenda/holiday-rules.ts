// Computed holidays (cmr-be PR #988, handoff-feriados-calculados.md): a holiday that MOVES every year
// (Good Friday, Thanksgiving) is now stored as a RULE instead of one row per year. These are the pure
// functions behind the editor's live preview — no network call needed to show this year's and next
// year's resolved date while the person is still picking the rule.

export type HolidayRule = "date" | "easter" | "nth_weekday";

// The editor shows FOUR choices even though the BE only has three `rule` values: a one-off date is
// still `rule: "date"`, just with `recursAnnually: false`. This is a UI-only discriminator.
export type HolidayFormType = "date" | "once" | "easter" | "nth_weekday";

export function holidayFormTypeToRule(type: HolidayFormType): { rule: HolidayRule; recursAnnually: boolean } {
  switch (type) {
    case "once":
      return { rule: "date", recursAnnually: false };
    case "easter":
      return { rule: "easter", recursAnnually: true };
    case "nth_weekday":
      return { rule: "nth_weekday", recursAnnually: true };
    case "date":
    default:
      return { rule: "date", recursAnnually: true };
  }
}

export function holidayFormTypeFromFestivo(f: { rule?: HolidayRule | null; recursAnnually: boolean }): HolidayFormType {
  const rule = f.rule ?? "date";
  if (rule === "easter") return "easter";
  if (rule === "nth_weekday") return "nth_weekday";
  return f.recursAnnually ? "date" : "once";
}

/** Easter Sunday for `year`, Gregorian calendar (anonymous/Meeus-Jones-Butcher algorithm). */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/** `easter` + `offsetDays` (negative = before Easter Sunday — Good Friday is −2). */
export function easterOffsetDate(year: number, offsetDays: number): { month: number; day: number } {
  const sunday = easterSunday(year);
  const d = new Date(Date.UTC(year, sunday.month - 1, sunday.day));
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** The Nth occurrence of `weekday` (1=Monday..7=Sunday) in `month` of `year`; `nth` is 1-5, or −1 for
 *  the LAST one. `null` when that occurrence doesn't exist that year/month (e.g. a nonexistent 5th
 *  Monday) — never guessed, the caller treats it as "not a holiday this year". */
export function nthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number,
  nth: number,
): { month: number; day: number } | null {
  const jsDay = weekday % 7; // our 1=Mon..7=Sun → JS's 0=Sun..6=Sat
  if (nth === -1) {
    const lastOfMonth = new Date(Date.UTC(year, month, 0));
    const back = (lastOfMonth.getUTCDay() - jsDay + 7) % 7;
    return { month, day: lastOfMonth.getUTCDate() - back };
  }
  const first = new Date(Date.UTC(year, month - 1, 1));
  const forward = (jsDay - first.getUTCDay() + 7) % 7;
  const day = 1 + forward + (nth - 1) * 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day > daysInMonth ? null : { month, day };
}

export interface HolidayRuleInput {
  rule: HolidayRule;
  easterOffsetDays?: number | null;
  ruleMonth?: number | null;
  ruleWeekday?: number | null;
  ruleNth?: number | null;
}

/** The resolved `{month, day}` for `year`, for a CALCULATED rule only (`easter`/`nth_weekday`) — a
 *  plain `date` rule has nothing to compute, the editor already has its date field. Incomplete input
 *  (still picking fields) or a nonexistent nth-weekday → `null`, never a guess. */
export function resolveCalculatedHolidayDate(input: HolidayRuleInput, year: number): { month: number; day: number } | null {
  if (input.rule === "easter") {
    return input.easterOffsetDays == null ? null : easterOffsetDate(year, input.easterOffsetDays);
  }
  if (input.rule === "nth_weekday") {
    if (!input.ruleMonth || !input.ruleWeekday || !input.ruleNth) return null;
    return nthWeekdayOfMonth(year, input.ruleMonth, input.ruleWeekday, input.ruleNth);
  }
  return null;
}

// --- The rule badge next to a holiday's resolved date (list view) ---------------------------------

export type HolidayRuleBadge =
  | { kind: "recurring" }
  | { kind: "once" }
  | { kind: "easter"; offsetDays: number }
  | { kind: "nth_weekday"; month: number; weekday: number; nth: number };

/** What the list's badge should say for a holiday — structured, not a translated string: the caller
 *  renders month/weekday names through next-intl (rule 3b), this only decides WHICH shape to show. */
export function holidayRuleBadge(f: {
  rule?: HolidayRule | null;
  recursAnnually: boolean;
  easterOffsetDays?: number | null;
  ruleMonth?: number | null;
  ruleWeekday?: number | null;
  ruleNth?: number | null;
}): HolidayRuleBadge {
  const rule = f.rule ?? "date";
  if (rule === "easter" && f.easterOffsetDays != null) return { kind: "easter", offsetDays: f.easterOffsetDays };
  if (rule === "nth_weekday" && f.ruleMonth && f.ruleWeekday && f.ruleNth) {
    return { kind: "nth_weekday", month: f.ruleMonth, weekday: f.ruleWeekday, nth: f.ruleNth };
  }
  return f.recursAnnually ? { kind: "recurring" } : { kind: "once" };
}
