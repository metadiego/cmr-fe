// The "Perdidas asignadas" supervision dashboard as CSV (cmr-be #915, handoff-callcenter-perdidas-
// supervision.md §Exportar a Excel): three blocks — ranking by operator (+ a TOTAL row), by booked
// center (including "Sin cita"), and the row-level detail — with the SAME filters as the screen.
// Pure: the component passes its translators/formatters; serialized by `toCsv` (lib/caja/export.ts)
// through the shared report bar. Tested in callcenter-supervision-csv.test.ts.
import type {
  MissedAssignedSupervisionByOperatorRow,
  MissedAssignedSupervisionCenterRow,
  MissedAssignedSupervisionRow,
  MissedAssignedSupervisionRowItem,
} from "../api/callcenter-missed-assigned.ts";

type T = (key: string, values?: Record<string, string | number>) => string;
type Row = (string | number)[];

function ratePercent(rate: number | null): string {
  return rate == null ? "" : `${rate}%`;
}

/** Ranking by operator, + a TOTAL row (handoff: "Posición, operadora y todas las medidas y tasas"). */
export function supervisionRankingCsv(
  rows: readonly MissedAssignedSupervisionByOperatorRow[],
  total: MissedAssignedSupervisionRow,
  o: { t: T; formatMinutes: (m: number | null) => string },
): Row[] {
  const { t, formatMinutes } = o;
  const head = [
    t("col.rank"),
    t("col.operator"),
    t("col.assignedPortfolio"),
    t("col.assignedKnown"),
    t("col.assignedNew"),
    t("col.calledBackRate"),
    t("col.calledBackByHer"),
    t("col.minutesToFirstCall"),
    t("col.answeredRate"),
    t("col.contacted"),
    t("col.newPatients"),
    t("col.booked"),
    t("col.conversionRate"),
    t("col.attended"),
    t("col.untouched"),
    t("col.expired"),
    t("col.doneAuto"),
    t("col.shareOfAssignedOperator"),
    t("col.targetShare"),
  ];
  // `shareOfAssigned`/`targetShare` (cmr-be #917 §5) only exist on a `byOperator` row, never on
  // `total` (no single operator to compare against a target) — the TOTAL line leaves them blank.
  const shares = (r: MissedAssignedSupervisionRow | MissedAssignedSupervisionByOperatorRow): [string | number, string | number] =>
    "shareOfAssigned" in r
      ? [ratePercent(r.shareOfAssigned), r.targetShare == null ? t("excluded") : ratePercent(r.targetShare)]
      : ["", ""];
  const line = (r: MissedAssignedSupervisionRow, rank: string | number, name: string): Row => [
    rank,
    name,
    r.byOrigin.portfolio.assigned,
    r.byOrigin.knownPatient.assigned,
    r.byOrigin.newCaller.assigned,
    ratePercent(r.rates.calledBack),
    r.calledBackByAssignee,
    formatMinutes(r.minutesToFirstCall.median),
    ratePercent(r.rates.answered),
    r.contacted,
    r.registered,
    r.booked,
    ratePercent(r.rates.booked),
    r.attended,
    r.untouched,
    r.expired,
    r.doneAuto,
    ...shares(r),
  ];
  return [head, ...rows.map((r) => line(r, r.rank, r.staffName)), line(total, "", t("totalRow"))];
}

/** By booked center, "Sin cita" included (handoff: the BE already places it last — not re-sorted here). */
export function supervisionCentersCsv(rows: readonly MissedAssignedSupervisionCenterRow[], o: { t: T }): Row[] {
  const { t } = o;
  const head = [
    t("col.center"),
    t("col.numbers"),
    t("col.appointments"),
    t("col.attended"),
    t("col.upcoming"),
    t("col.notAttended"),
    t("col.newCallers"),
    t("col.shareOfAssigned"),
  ];
  return [
    head,
    ...rows.map((r) => [
      r.centerId === null ? t("noAppointmentCenter") : (r.centerName ?? ""),
      r.numbers,
      r.appointments,
      r.attended,
      r.upcoming,
      r.notAttended,
      r.newCallers,
      ratePercent(r.shareOfAssigned),
    ]),
  ];
}

/** One row per number, with its operator's rank and its own booked center (handoff: "sin paginar,
 *  es lo que se exporta"). A row with several `bookings` lists only the first — the screen's own
 *  detail table does the same, so the export and the screen never disagree. */
export function supervisionDetailCsv(
  items: readonly MissedAssignedSupervisionRowItem[],
  o: {
    t: T;
    tOrigin: (origin: MissedAssignedSupervisionRowItem["origin"]) => string;
    tStatus: (status: MissedAssignedSupervisionRowItem["status"]) => string;
    formatDate: (iso: string) => string;
  },
): Row[] {
  const { t, tOrigin, tStatus, formatDate } = o;
  const head = [
    t("col.number"),
    t("col.operator"),
    t("col.rank"),
    t("col.shareOfAssignedOperator"),
    t("col.targetShare"),
    t("col.origin"),
    t("col.patient"),
    t("col.status"),
    t("col.callbacks"),
    t("col.firstCallback"),
    t("col.contacted"),
    t("col.newPatients"),
    t("col.bookedCenter"),
    t("col.bookedDate"),
    t("col.appointmentOutcome"),
  ];
  return [
    head,
    ...items.map((it) => {
      const booking = it.bookings[0];
      return [
        it.number,
        it.staffName ?? "",
        it.operatorRank ?? "",
        ratePercent(it.operatorShareOfAssigned),
        it.operatorTargetShare == null ? t("excluded") : ratePercent(it.operatorTargetShare),
        tOrigin(it.origin),
        it.patientName ?? "",
        tStatus(it.status),
        it.callbacks,
        it.firstCallbackAt ? formatDate(it.firstCallbackAt) : "",
        it.contacted ? t("yes") : t("no"),
        it.registered ? t("yes") : t("no"),
        booking ? booking.centerName : "",
        booking ? formatDate(booking.date) : "",
        it.appointmentOutcome ? t(`appointmentOutcome.${it.appointmentOutcome}`) : "",
      ];
    }),
  ];
}

/** Stitches the three blocks into one CSV, one blank row between them (no existing multi-block
 *  precedent in `lib/caja/export.ts`'s other callers — this is the simplest separator Excel reads
 *  cleanly as three distinct tables). */
export function combineSupervisionCsvBlocks(blocks: readonly Row[][]): Row[] {
  const out: Row[] = [];
  blocks.forEach((block, i) => {
    if (i > 0) out.push([]);
    out.push(...block);
  });
  return out;
}
