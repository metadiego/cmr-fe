// Who attends a resource or one consumption line (cmr-be PR 4: `staffFunction`, replacing the free
// `staffRole` word). The value is a task-function slug, or null: on a resource, null = it needs no
// person; on a line, null = the line takes the resource's function (and needs no person when the
// resource has none either).

/** The task functions a resource or line may name: cmr-be validates `staffFunction` against these. */
export const SEAT_FUNCTIONS = ["technician", "nurse", "doctor"] as const;
export type SeatFunction = (typeof SEAT_FUNCTIONS)[number];

/** The select's value for null (a Radix select item cannot carry an empty value). */
export const NO_PERSON = "__none__";

export function toSeatChoice(value: string | null | undefined): string {
  return value ? value : NO_PERSON;
}

export function fromSeatChoice(choice: string): string | null {
  return choice === NO_PERSON ? null : choice;
}

/** The function that attends a line: its own, else the resource's, else none (null). */
export function effectiveSeatFunction(
  lineFunction: string | null | undefined,
  resourceFunction: string | null | undefined,
): string | null {
  return lineFunction || resourceFunction || null;
}
