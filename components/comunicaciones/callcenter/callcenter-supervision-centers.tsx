"use client";

import { useTranslations } from "next-intl";

import type {
  MissedAssignedSupervisionByOperatorCenterRow,
  MissedAssignedSupervisionCenterRow,
} from "@/lib/api/callcenter-missed-assigned";
import { formatRatePercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { Panel, RecordTable, Th, Td, EmptyState } from "@/components/kit/panel";

// cmr-be #915, handoff §Pantalla 4: comparison by the CENTER WHERE THE APPOINTMENT WAS BOOKED, not the
// operator's own center (there is only ONE call center for every clinic — operators are not tied to
// one). The BE always places "Sin cita" (`centerId: null`) last; this never re-sorts it.
export function CallcenterSupervisionCenters({
  byBookedCenter,
  byOperatorCenter,
}: {
  byBookedCenter: readonly MissedAssignedSupervisionCenterRow[];
  byOperatorCenter: readonly MissedAssignedSupervisionByOperatorCenterRow[];
}) {
  const t = useTranslations("callcenter.supervision");

  const operators = Array.from(new Map(byOperatorCenter.map((r) => [r.staffId, r.staffName])).entries());
  const centers = byBookedCenter.map((c) => ({ id: c.centerId, name: c.centerId === null ? t("noAppointmentCenter") : (c.centerName ?? "") }));
  const cell = (staffId: string, centerId: string | null) =>
    byOperatorCenter.find((r) => r.staffId === staffId && r.centerId === centerId) ?? null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title={t("centers.title")}>
        {byBookedCenter.length === 0 ? (
          <EmptyState>{t("centers.empty")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("col.center")}</Th>
                <Th right>{t("col.numbers")}</Th>
                <Th right>{t("col.appointments")}</Th>
                <Th right>{t("col.attended")}</Th>
                <Th right>{t("col.upcoming")}</Th>
                <Th right>{t("col.notAttended")}</Th>
                <Th right>{t("col.newCallers")}</Th>
                <Th right>{t("col.shareOfAssigned")}</Th>
              </>
            }
          >
            {byBookedCenter.map((c) => (
              <tr key={c.centerId ?? "none"}>
                <Td>{c.centerId === null ? <span className="text-muted-foreground">{t("noAppointmentCenter")}</span> : (c.centerName ?? "—")}</Td>
                <Td className="text-right tabular-nums">{c.numbers}</Td>
                <Td className="text-right tabular-nums">{c.appointments}</Td>
                <Td className="text-right tabular-nums">{c.attended}</Td>
                <Td className="text-right tabular-nums">{c.upcoming}</Td>
                <Td className="text-right tabular-nums">{c.notAttended}</Td>
                <Td className="text-right tabular-nums">{c.newCallers}</Td>
                <Td className="text-right tabular-nums">{formatRatePercent(c.shareOfAssigned)}</Td>
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>

      <Panel title={t("centers.matrixTitle")} description={t("centers.matrixHint")}>
        {operators.length === 0 || centers.length === 0 ? (
          <EmptyState>{t("centers.empty")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("col.operator")}</Th>
                {centers.map((c) => (
                  <Th key={c.id ?? "none"} right>{c.name}</Th>
                ))}
              </>
            }
          >
            {operators.map(([staffId, staffName]) => (
              <tr key={staffId}>
                <Td>{staffName}</Td>
                {centers.map((c) => (
                  <Td key={c.id ?? "none"} className="text-right tabular-nums">{cell(staffId, c.id)?.appointments ?? 0}</Td>
                ))}
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>
    </div>
  );
}
