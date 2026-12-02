import { addDays, weekdayOf } from "../recurring-plan.ts";
import { normalizeTime, type DaySlots } from "./availability.ts";
import { MAX_SESSIONS, setRowTime, type SeriesItem } from "./series-booking.ts";
import { seriesDates } from "./series.ts";

// The row-list operations behind a weekly series once the user edits it by hand: change one row's
// date, add the next date, regenerate from start + every + count, and the checks a picked date must
// pass. Rows keep their position (a changed date stays where it was; an added date goes last).

/** A row as the form keeps it: `fitTime` = its date just changed, fit the time once that day loads. */
export interface EditableItem extends SeriesItem {
  fitTime?: boolean;
}

export type DateRejection = "past" | "sunday" | "taken";

/** The generated list: start + every N weeks, `count` dates, no per-row time. */
export function generateItems(start: string, everyWeeks: 1 | 2, count: number): EditableItem[] {
  return seriesDates(start, everyWeeks, count).map((date) => ({ date }));
}

/**
 * Why `date` cannot be row `index`'s date (index null = a new row): before today, a Sunday (the
 * clinic is closed) or already another row's date (the BE keeps one session per patient, service
 * and day). Null = allowed.
 */
export function rejectDate(
  items: SeriesItem[],
  index: number | null,
  date: string,
  today: string,
): DateRejection | null {
  if (date < today) return "past";
  if (weekdayOf(date) === 0) return "sunday";
  if (items.some((it, i) => i !== index && it.date === date)) return "taken";
  return null;
}

/** Row `index` takes `date` (its time override is kept and re-fitted once the day loads). */
export function replaceDate(items: EditableItem[], index: number, date: string): EditableItem[] {
  return items.map((it, i) => (i === index ? { ...it, date, fitTime: true } : it));
}

/**
 * The date "+ Add date" proposes: `everyWeeks` weeks after the latest row, stepping on by the same
 * cadence past Sundays, taken dates and the past. Null = none (no rows, or the max is reached).
 */
export function nextDate(items: SeriesItem[], everyWeeks: 1 | 2, today: string): string | null {
  if (items.length === 0 || items.length >= MAX_SESSIONS) return null;
  const latest = items.reduce((m, it) => (it.date > m ? it.date : m), items[0].date);
  let date = addDays(latest, everyWeeks * 7);
  // A Sunday row repeats on Sundays forever: step to Monday once, then keep the cadence.
  if (weekdayOf(date) === 0) date = addDays(date, 1);
  for (let guard = 0; guard < 60 && rejectDate(items, null, date, today); guard++) {
    date = addDays(date, everyWeeks * 7);
    if (weekdayOf(date) === 0) date = addDays(date, 1);
  }
  return rejectDate(items, null, date, today) ? null : date;
}

/** Appends `date` as a new row (series time, fitted once the day loads); max 20 rows. */
export function addItem(items: EditableItem[], date: string): EditableItem[] {
  if (items.length >= MAX_SESSIONS) return items;
  return [...items, { date, fitTime: true }];
}

/**
 * The time a row whose date changed should take on `day`: its own time when that slot is free, else
 * the day's first free time. With nothing free, a FULL slot is still bookable (the BE overbooks and
 * warns, «therapies.full»): its own time if that one is full, else the first full one, so the row
 * shows the overbook warning instead of landing on a closed or past hour that blocks «Agendar»
 * (Bayamón, 2-dec-2026: every hour full and the default 09:00 already gone). Nothing bookable at all:
 * its own time unchanged (the status then shows closed).
 */
export function fittedTime(day: DaySlots | null, current: string): string {
  const cur = normalizeTime(current);
  const bookable = (day?.slots ?? []).filter((s) => s.state !== "unavailable");
  const free = bookable.filter((s) => s.free > 0);
  if (free.some((s) => normalizeTime(s.time) === cur)) return cur;
  if (free.length) return normalizeTime(free[0].time);
  if (bookable.some((s) => normalizeTime(s.time) === cur)) return cur;
  return bookable.length ? normalizeTime(bookable[0].time) : cur;
}

/**
 * Resolves every `fitTime` row whose day has loaded (`days[date]` defined; "error" just clears the
 * flag). Returns the same array when nothing changed, so a caller can skip the state update.
 */
export function fitLoadedTimes(
  items: EditableItem[],
  days: Record<string, DaySlots | null | "error">,
  seriesTime: string,
): EditableItem[] {
  let changed = false;
  let out = items;
  items.forEach((it, i) => {
    if (!it.fitTime) return;
    const day = days[it.date];
    if (day === undefined) return;
    changed = true;
    const time = day === "error" ? normalizeTime(it.time ?? seriesTime) : fittedTime(day, it.time ?? seriesTime);
    out = setRowTime(out, i, time, seriesTime);
  });
  return changed ? out : items;
}

/**
 * The "Semanal" series: walks forward from `start` (inclusive) one day at a time and keeps the days
 * whose weekday is in `weekdays` (1..6 = Mon..Sat, `getUTCDay` numbering), until `count` rows. The
 * start's weekday always counts (unless `startCounts` is false), so the first row is the start.
 * Sundays never match; holidays are not skipped.
 */
export function generateWeeklyPattern(
  start: string,
  weekdays: readonly number[],
  count: number,
  opts: { startCounts?: boolean } = {},
): EditableItem[] {
  const wanted = new Set(weekdays.filter((d) => d >= 1 && d <= 6));
  // `startCounts: false` (patient desk therapy form): only the chosen weekdays, none chosen = no rows.
  if (opts.startCounts !== false) wanted.add(weekdayOf(start));
  wanted.delete(0);
  if (wanted.size === 0) return [];
  const items: EditableItem[] = [];
  let date = start;
  // The start's weekday is in `wanted` (a Sunday start is the only exception: step past it).
  for (let guard = 0; items.length < count && guard < 7 * MAX_SESSIONS * 2 + 7; guard++) {
    if (wanted.has(weekdayOf(date))) items.push({ date });
    date = addDays(date, 1);
  }
  return items;
}

/**
 * Toggles `day` in the selected weekdays (the times per week are the days chosen). The start's weekday
 * cannot be removed. Selected days keep the order they were added in.
 */
export function toggleWeekday(selected: number[], day: number, startDay: number): number[] {
  if (day === startDay) return selected;
  if (selected.includes(day)) return selected.filter((d) => d !== day);
  return [...selected, day];
}
