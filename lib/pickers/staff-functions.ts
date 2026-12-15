// Every staff picker says WHICH function it lists (owner, 28-nov-2026: «scheduling medical shows doctors,
// nursing shows nurses, operators shows operators»). The function is the one parameter of
// `listStaffByFunction` (lib/api/personal.ts); lib/pickers/staff-pickers-scan.test.ts fails on a screen
// that reads staff any other way without a reasoned exemption.

/** The task functions of the catalog: mirror of cmr-be `src/modules/staff-functions/function-aliases.ts` TASK_FUNCTIONS. */
export const STAFF_FUNCTIONS = [
  "doctor",
  "nurse",
  "technician",
  "front_desk",
  "cashier",
  "operator",
  "billing",
  "accounting",
  "manager",
] as const;

/** A task function, or a service function (`service-<service slug>`, one per active service). */
export type StaffFunction = (typeof STAFF_FUNCTIONS)[number] | `service-${string}`;

export function isStaffFunction(s: string): s is StaffFunction {
  return (STAFF_FUNCTIONS as readonly string[]).includes(s) || /^service-.+/.test(s);
}

interface PickerRow {
  id: string;
  name?: string | null;
  lastName?: string | null;
  worksHere?: boolean;
}

const fullName = (r: PickerRow) => [r.name, r.lastName].filter(Boolean).join(" ");

/**
 * The lists of several functions as one picker list, the way cmr-be merges a board column's functions
 * (`personal.opciones.ts` porCapacidades): one row per person, «here» when here for any of them, «here»
 * first, each part by name. A single list is returned untouched (the BE's order).
 */
export function mergeFunctionLists<T extends PickerRow>(lists: readonly (readonly T[])[]): T[] {
  if (lists.length === 1) return [...lists[0]];
  const byId = new Map<string, T>();
  for (const list of lists)
    for (const r of list) {
      const seen = byId.get(r.id);
      if (!seen) byId.set(r.id, r);
      else if (r.worksHere && !seen.worksHere) byId.set(r.id, { ...seen, worksHere: true });
    }
  return [...byId.values()].sort(
    (a, b) => Number(b.worksHere === true) - Number(a.worksHere === true) || fullName(a).localeCompare(fullName(b)),
  );
}
