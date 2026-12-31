export type CallbackGroupKind = "overdue" | "today" | "tomorrow" | "date" | "noDay";

export type CallbackGroup<T> = {
  kind: CallbackGroupKind;
  date: string | null;
  items: T[];
};

export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function isOverdue(promisedDate: string | null, today: string): boolean {
  return promisedDate !== null && promisedDate < today;
}

// Past promises first (they are the urgent ones), then today, tomorrow, later days; no day last.
export function groupCallbackRequests<T extends { promisedDate: string | null }>(
  items: readonly T[],
  today: string,
): CallbackGroup<T>[] {
  const tomorrow = addDays(today, 1);
  const byDate = new Map<string, T[]>();
  const noDay: T[] = [];
  for (const item of items) {
    if (item.promisedDate === null) {
      noDay.push(item);
      continue;
    }
    const list = byDate.get(item.promisedDate) ?? [];
    list.push(item);
    byDate.set(item.promisedDate, list);
  }
  const groups: CallbackGroup<T>[] = [...byDate.keys()]
    .sort()
    .map((date) => ({
      kind: isOverdue(date, today) ? "overdue" : date === today ? "today" : date === tomorrow ? "tomorrow" : "date",
      date,
      items: byDate.get(date) ?? [],
    }));
  if (noDay.length) groups.push({ kind: "noDay", date: null, items: noDay });
  return groups;
}

export function pendingBadgeText(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}
