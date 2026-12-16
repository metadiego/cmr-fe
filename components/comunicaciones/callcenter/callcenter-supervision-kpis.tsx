"use client";

import { useTranslations } from "next-intl";

import type { MissedAssignedSupervisionRow } from "@/lib/api/callcenter-missed-assigned";
import { formatHoursMinutes, formatRatePercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { StatGrid, Stat } from "@/components/kit/panel";

// cmr-be #915, handoff §Pantalla 2: the `total` row as a card strip. "Sin tocar + vencidas" is ONE
// card (the handoff's own grouping) so a manager sees the number that needs action without adding
// the two in their head — red only when it is actually > 0, never a permanently alarming card.
export function CallcenterSupervisionKpis({ total }: { total: MissedAssignedSupervisionRow }) {
  const t = useTranslations("callcenter.supervision");
  const newCallersAssigned = total.byOrigin.newCaller.assigned;
  const untouchedExpired = total.untouched + total.expired;

  return (
    <StatGrid variant="cards" cols={4}>
      <Stat label={t("kpi.assigned")} value={total.assigned} />
      <Stat
        label={t("kpi.calledBack")}
        value={formatRatePercent(total.rates.calledBack)}
        hint={t("kpi.calledBackBreakdown", { mine: total.calledBackByAssignee, other: total.calledBackByOther, unknown: total.calledBackByUnknown })}
      />
      <Stat label={t("kpi.answered")} value={formatRatePercent(total.rates.answered)} />
      <Stat label={t("kpi.minutesToFirstCall")} value={formatHoursMinutes(total.minutesToFirstCall.median)} />
      <Stat label={t("kpi.newPatients")} value={`${total.registered} / ${newCallersAssigned}`} hint={t("kpi.newPatientsHint")} />
      <Stat label={t("kpi.booked")} value={total.booked} hint={formatRatePercent(total.rates.booked)} />
      <Stat label={t("kpi.attended")} value={total.attended} />
      <Stat
        label={t("kpi.untouchedExpired")}
        value={untouchedExpired}
        tone={untouchedExpired > 0 ? "danger" : undefined}
        hint={t("kpi.untouchedExpiredHint", { untouched: total.untouched, expired: total.expired })}
      />
    </StatGrid>
  );
}
