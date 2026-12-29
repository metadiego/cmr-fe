// A day whose therapies start every 5 minutes has over a hundred times: the pickers show its HOURS and,
// under the one that is open, its starts. A day with one or two starts an hour stays a flat list.

export interface HourGroup<T> {
  /** "HH" */
  hour: string;
  /** The hour's starts, in the order given. */
  starts: T[];
}

/** More starts than this in one hour and the hour becomes a step of its own. */
const FLAT_STARTS_PER_HOUR = 2;

/** The starts by hour, or null when the day is short enough to list flat. */
export function startHours<T extends { time: string }>(starts: readonly T[]): HourGroup<T>[] | null {
  const byHour = new Map<string, T[]>();
  for (const s of starts) {
    const hour = s.time.slice(0, 2);
    const there = byHour.get(hour);
    if (there) there.push(s);
    else byHour.set(hour, [s]);
  }
  const groups = [...byHour].map(([hour, list]) => ({ hour, starts: list }));
  return groups.some((g) => g.starts.length > FLAT_STARTS_PER_HOUR) ? groups : null;
}

/** The start an hour stands for when it is chosen whole: its first free one, else its first bookable one. */
export function firstStart<T>(starts: readonly T[], isFree: (s: T) => boolean, isBookable: (s: T) => boolean): T | undefined {
  return starts.find(isFree) ?? starts.find(isBookable);
}
