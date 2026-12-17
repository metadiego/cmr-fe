"use client";

import { useTranslations } from "next-intl";

import type { MissedAssignedSupervisionRow } from "@/lib/api/callcenter-missed-assigned";
import { formatHoursMinutes, formatRatePercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { StatGrid, Stat } from "@/components/kit/panel";
import { Tooltip } from "@/components/ui/tooltip";

// cmr-be #915, handoff §Pantalla 2: the `total` row as a card strip. "Sin tocar + vencidas" is ONE
// card (the handoff's own grouping) so a manager sees the number that needs action without adding
// the two in their head — red only when it is actually > 0, never a permanently alarming card.
//
// Owner feedback (16-dic, handoff-perdidas-supervision-pantalla-completa.md): labels and even NUMBERS
// were truncating on this 8-card strip. `wrapLabel`/`noTruncateValue` are opt-in Stat props (this
// screen only — every other StatGrid caller is unchanged) and `cols={8}` fits all 8 in one row on a
// wide screen; a `Tooltip` carries the fuller description for cards whose breakdown no longer fits
// as a visible `hint` line.
export function CallcenterSupervisionKpis({ total }: { total: MissedAssignedSupervisionRow }) {
  const t = useTranslations("callcenter.supervision");
  const newCallersAssigned = total.byOrigin.newCaller.assigned;
  const untouchedExpired = total.untouched + total.expired;
  const calledBackHint = t("kpi.calledBackBreakdown", {
    mine: total.calledBackByAssignee,
    other: total.calledBackByOther,
    unknown: total.calledBackByUnknown,
  });
  const untouchedExpiredHint = t("kpi.untouchedExpiredHint", { untouched: total.untouched, expired: total.expired });

  return (
    <StatGrid variant="cards" cols={8}>
      <Stat label={t("kpi.assigned")} value={total.assigned} wrapLabel noTruncateValue />
      <Tooltip content={calledBackHint}>
        <Stat label={t("kpi.calledBack")} value={formatRatePercent(total.rates.calledBack)} hint={calledBackHint} wrapLabel noTruncateValue />
      </Tooltip>
      <Stat label={t("kpi.answered")} value={formatRatePercent(total.rates.answered)} wrapLabel noTruncateValue />
      <Stat label={t("kpi.minutesToFirstCall")} value={formatHoursMinutes(total.minutesToFirstCall.median)} wrapLabel noTruncateValue />
      <Stat label={t("kpi.newPatients")} value={`${total.registered} / ${newCallersAssigned}`} hint={t("kpi.newPatientsHint")} wrapLabel noTruncateValue />
      <Stat label={t("kpi.booked")} value={total.booked} hint={formatRatePercent(total.rates.booked)} wrapLabel noTruncateValue />
      <Stat label={t("kpi.attended")} value={total.attended} wrapLabel noTruncateValue />
      <Tooltip content={untouchedExpiredHint}>
        <Stat
          label={t("kpi.untouchedExpired")}
          value={untouchedExpired}
          tone={untouchedExpired > 0 ? "danger" : undefined}
          hint={untouchedExpiredHint}
          wrapLabel
          noTruncateValue
        />
      </Tooltip>
      {/* cmr-be #917 §6: "Hechos" split out so a manager can see how much the system closed on its
          own (an outgoing call) versus a person's own click. */}
      <Stat label={t("kpi.done")} value={total.done} hint={t("kpi.doneAutoHint", { doneAuto: total.doneAuto })} wrapLabel noTruncateValue />
    </StatGrid>
  );
}
