// «Is one of these charts this person?» when a patient moves to another center and the destination has a
// chart that MAY be them (cmr-be docs/specs/traslado-posible-misma-persona.md). Pure, tested.

import { ApiError } from "../api/types.ts"
import type {
  CenterTransferChartRef,
  SamePersonDecision,
} from "../api/patient-center-transfer.ts"

export const POSSIBLE_SAME_PERSON = "PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER"

/**
 * The charts to ask about, or null when there is nothing to ask. No charts = the user cannot read that
 * center: they are never asked, the destination answers when it accepts the move.
 */
export function possibleCharts(
  conflict: { code?: string; charts?: unknown } | null | undefined
): CenterTransferChartRef[] | null {
  if (conflict?.code !== POSSIBLE_SAME_PERSON) return null
  const charts = conflict.charts
  return Array.isArray(charts) && charts.length
    ? (charts as CenterTransferChartRef[])
    : null
}

/** The answer: the id of the chart that is this person, or null = none of them is. */
export function decisionFor(
  charts: readonly CenterTransferChartRef[],
  chosen: string | null,
  previous?: SamePersonDecision
): SamePersonDecision {
  if (chosen) return { samePersonId: chosen }
  return {
    otherPersonIds: [
      ...new Set([
        ...(previous?.otherPersonIds ?? []),
        ...charts.map((c) => c.id),
      ]),
    ],
  }
}

/**
 * Asks the user; undefined = they closed the question without answering. `saidDifferentId` is the chart just
 * picked as this person when a saved answer already says it is another one (cmr-be, same 409).
 */
export type AskSamePerson = (
  charts: CenterTransferChartRef[],
  saidDifferentId: string | null
) => Promise<string | null | undefined>

/**
 * Runs a move and, each time the BE answers that a chart may be this person, asks and repeats it with
 * the answer (that 409 writes nothing). Resolves to null when the user closes the question; any other
 * error is thrown as it came.
 */
export async function withSamePersonQuestion<T>(
  run: (decision?: SamePersonDecision) => Promise<T>,
  ask: AskSamePerson,
  initial?: SamePersonDecision
): Promise<T | null> {
  let decision = initial
  for (;;) {
    try {
      return await run(decision)
    } catch (err) {
      const charts =
        err instanceof ApiError && err.status === 409
          ? possibleCharts({ code: err.code, charts: err.data?.charts })
          : null
      if (!charts) throw err
      const said = err instanceof ApiError ? err.data?.saidDifferentId : null
      const chosen = await ask(charts, typeof said === "string" ? said : null)
      if (chosen === undefined) return null
      decision = decisionFor(charts, chosen, decision)
    }
  }
}

/** The patient's chart in the destination when the BE answered «already there, nothing to move». */
export function chartAlreadyThere(err: unknown): string | null {
  if (!(err instanceof ApiError) || err.code !== "PATIENT_MOVE_NOTHING")
    return null
  return typeof err.data?.chartId === "string" ? err.data.chartId : null
}
