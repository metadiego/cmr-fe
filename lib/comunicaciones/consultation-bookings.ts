import type { BookingMeasures, CallsReport } from "../api/calls-report.ts";
import { funnelStepPercent } from "./callcenter-dashboard.ts";

export type ConsultationSplit = { booked: number; arrived: number; attended: number };
export type ConsultationBookingCounts = ConsultationSplit & { newPatients: ConsultationSplit; followUps: ConsultationSplit };
export type ConsultationBookingRow = ConsultationBookingCounts & { staffId: string | null; staffName: string | null; rank?: number | null };

/** The report's booking measures as this panel shows them; a follow-up is whatever is not a first visit. */
function countsOf(m: BookingMeasures): ConsultationBookingCounts {
  return {
    booked: m.bookings,
    arrived: m.arrived,
    attended: m.attended,
    newPatients: { booked: m.newBookings, arrived: m.newArrived, attended: m.newAttended },
    followUps: {
      booked: m.bookings - m.newBookings,
      arrived: m.arrived - m.newArrived,
      attended: m.attended - m.newAttended,
    },
  };
}

export function consultationBookings(report: CallsReport<BookingMeasures>): {
  total: ConsultationBookingCounts;
  byOperator: ConsultationBookingRow[];
} {
  return {
    total: countsOf(report.total),
    byOperator: report.rows.map((r) => ({
      staffId: r.group.bookedBy,
      staffName: r.labels.bookedBy,
      rank: r.rank,
      ...countsOf(r),
    })),
  };
}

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
