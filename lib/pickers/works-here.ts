// «Others with this function» in staff pickers (cmr-be PR 3, docs/specs/capacity-reads-functions-handoff-be.md
// §1.1). The BE lists whoever holds the function, those who WORK in the picker's center first (agenda there or
// home center), then the rest. Board options mark it with `group`, REST staff rows with `worksHere`.
// The order is the BE's: the FE never reorders, it only starts a second section at the first «others» row.

/** The mark either source carries. Absent (an old BE) means no section. */
export interface WorksHereMark {
  group?: string | null;
  worksHere?: boolean | null;
}

export function isOthers(x: WorksHereMark): boolean {
  return x.group === "others" || x.worksHere === false;
}

/** Splits at the first «others» row without reordering; no mark at all → everything in `here`. */
export function splitHereOthers<T extends WorksHereMark>(items: readonly T[]): { here: T[]; others: T[] } {
  const first = items.findIndex(isOthers);
  if (first < 0) return { here: [...items], others: [] };
  return { here: items.slice(0, first), others: items.slice(first) };
}

/** A REST row's `worksHere` as a board option's `group`, so a row turned into an option keeps its section. */
export function groupOfRow(worksHere: boolean | null | undefined): "here" | "others" | undefined {
  if (worksHere == null) return undefined;
  return worksHere ? "here" : "others";
}

/** A capacity roster row (GET /staff/capacity-by/:cap) as a board-style option, keeping its section. */
export function optionOfStaffRow(p: { id: string; name: string; lastName?: string | null; worksHere?: boolean | null }): {
  value: string;
  label: string;
  group?: "here" | "others";
} {
  const group = groupOfRow(p.worksHere);
  return { value: p.id, label: `${p.name} ${p.lastName ?? ""}`.trim(), ...(group ? { group } : {}) };
}

/**
 * The saved value a staff picker must still show when it is not among the options (owner, 5-dic-2026:
 * every record shows who did it, even someone without the picker's functions now). `null` when there is
 * nothing to add: no saved value, or it is already listed. Used by StaffSelectItems' `current`.
 */
export function missingCurrent<C extends { value: string | null | undefined }>(
  values: readonly string[],
  current: C | null | undefined,
): (C & { value: string }) | null {
  if (!current?.value || values.includes(current.value)) return null;
  return current as C & { value: string };
}

/** Prefix of the synthetic value a picker uses for a saved NAME with no id behind it (board cells). */
export const SAVED_NAME_VALUE = "__saved_name__:";

/**
 * The `current` of a picker whose record carries only the projected name (a board cell: `fd_enfermera` =
 * "Ana Ruiz"), not the id. The option whose label matches IS the current value; when none matches, a
 * synthetic value still names it, so the select shows it instead of a blank. Picking that synthetic value
 * changes nothing (`isSavedName`). `null` when nothing is saved.
 */
export function currentByName(
  options: ReadonlyArray<{ value: string; label: string }>,
  name: string | null | undefined,
): { value: string; label: string } | null {
  if (!name) return null;
  const match = options.find((o) => o.label === name || o.value === name);
  return match ? { value: match.value, label: match.label } : { value: `${SAVED_NAME_VALUE}${name}`, label: name };
}

export const isSavedName = (v: string): boolean => v.startsWith(SAVED_NAME_VALUE);
