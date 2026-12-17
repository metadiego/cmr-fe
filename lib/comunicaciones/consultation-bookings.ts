import type { ConsultationBookingCounts, ConsultationBookingRow } from "../api/callcenter-missed-assigned.ts";
import { funnelStepPercent } from "./callcenter-dashboard.ts";

export type ConsultationCounterGroup = "all" | "newPatients" | "followUps";
export type ConsultationCounterStep = "booked" | "arrived" | "attended";
export type ConsultationCounter = { group: ConsultationCounterGroup; step: ConsultationCounterStep; value: number; percent: number | null };

const STEPS: ConsultationCounterStep[] = ["booked", "arrived", "attended"];

/** The nine counters of citas-de-consulta-por-operadora-handoff-fe.md, in on-screen order: all,
 *  new patients, follow-ups — each booked / arrived / attended, the percent always over the TOTAL
 *  booked ("porcentaje bajo cada uno sobre «Agendadas»"). */
export function consultationCounters(total: ConsultationBookingCounts): ConsultationCounter[] {
  const base = total.booked;
  const groups: [ConsultationCounterGroup, Record<ConsultationCounterStep, number>][] = [
    ["all", total],
    ["newPatients", total.newPatients],
    ["followUps", total.followUps],
  ];
  return groups.flatMap(([group, split]) =>
    STEPS.map((step) => ({ group, step, value: split[step], percent: funnelStepPercent(split[step], base) })),
  );
}

/** Manager table order: by the BE's `rank` (ties share it), then name; rows without a rank last. */
export function sortByRank(rows: readonly ConsultationBookingRow[]): ConsultationBookingRow[] {
  return [...rows].sort(
    (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || (a.staffName ?? "").localeCompare(b.staffName ?? ""),
  );
}
