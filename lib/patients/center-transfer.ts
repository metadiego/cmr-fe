// What the «Pasar a otro centro» dialog may do with a simulation (handoff
// docs/specs/pasar-paciente-a-otro-centro.md). Pure, tested.

import type { CenterTransferSimulation } from "../api/patient-center-transfer.ts"

export type CenterOption = { id: string; name: string; active?: boolean }

/** Every OTHER active center, by name. A center with no `active` flag counts as active. */
export function destinationCenters<C extends CenterOption>(
  centers: readonly C[],
  current: string | null | undefined
): C[] {
  const seen = new Set<string>()
  return centers
    .filter(
      (c) =>
        c.id !== current &&
        c.active !== false &&
        !seen.has(c.id) &&
        seen.add(c.id)
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}

export type TransferBlock =
  | { key: "heldByOther"; center: string; names: string }
  | { key: "duplicateCharts"; center: string; n: number }
  | null

/** A conflict blocks Confirmar, with the sentence that explains it; anything else does not. Reads both
 *  conflict shapes: `{code, charts}` today and `{code, count, charts}` (charts maybe empty) after the BE follow-up. */
export function transferBlock(
  sim: CenterTransferSimulation | null
): TransferBlock {
  const c = sim?.conflict
  if (!sim || !c) return null
  // A chart that may be this person is asked about on Confirmar (same-person-question.ts), never a block.
  if (c.code === "PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER") return null
  const center = sim.destination.name
  const charts = c.charts ?? []
  if (c.code === "PATIENT_DUPLICATE_CHARTS_IN_CENTER")
    return {
      key: "duplicateCharts",
      center,
      n: Number.isFinite(c.count) ? (c.count as number) : charts.length,
    }
  const names = charts
    .map((x) =>
      [x.name, x.medicalRecordNumber ? `#${x.medicalRecordNumber}` : null]
        .filter(Boolean)
        .join(" ")
    )
    .filter(Boolean)
    .join(", ")
  return { key: "heldByOther", center, names: names || "—" }
}

/** The destination record the confirm answered, under either name. */
export const confirmedRecord = (chart: {
  record?: string | null
  medicalRecordNumber?: string | null
}): string | null => chart.medicalRecordNumber ?? chart.record ?? null

/** Pending sessions that move: the BE's total when present, else the packages' sum. */
export function sessionsMoving(sim: CenterTransferSimulation): number {
  if (Number.isFinite(sim.sessions)) return sim.sessions
  return sim.packages.reduce(
    (s, p) => s + Math.max(0, Number(p.pending) || 0),
    0
  )
}

/** A same-patient move in the «Transferir tratamiento» tab is TOTAL when every pending package is ticked
 *  with all its sessions (or there is nothing pending). */
export function selfMoveIsTotal(
  pending: readonly { id: string; pending: number }[],
  checked: Readonly<Record<string, boolean>>,
  sessions: Readonly<Record<string, string>>
): boolean {
  return pending.every(
    (p) => checked[p.id] && Number(sessions[p.id] ?? p.pending) === p.pending
  )
}

export type CenterMoveItem = { packageId: string; sessions: number }

/** The center move's `items` (cmr-be #809): `undefined` when the move is TOTAL (the BE moves every package
 *  whole), else the ticked packages with their sessions. An EMPTY list must never be sent (400 «items should
 *  not be empty»): the tab lists the packages as missing instead. */
export function centerMoveItems(
  pending: readonly { id: string; pending: number }[],
  checked: Readonly<Record<string, boolean>>,
  sessions: Readonly<Record<string, string>>
): CenterMoveItem[] | undefined {
  if (selfMoveIsTotal(pending, checked, sessions)) return undefined
  return pending
    .filter((p) => checked[p.id])
    .map((p) => ({
      packageId: p.id,
      sessions: Number(sessions[p.id] ?? p.pending),
    }))
}
