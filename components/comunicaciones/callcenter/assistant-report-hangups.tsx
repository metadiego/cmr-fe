"use client";

import { useTranslations, useFormatter } from "next-intl";

import type { AssistantReportHangups } from "@/lib/api/callcenter-assistant-report";
import { formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { Panel, RecordTable, Th, Td, EmptyState } from "@/components/kit/panel";
import { HangupBadge } from "./hangup-badge";

/**
 * "Llamaron y colgaron enseguida" (cmr-be PR #995) — sits above the calls table on the Marypili daily
 * report. Always rendered, even with zero callers that day: the handoff is explicit that this block
 * is visible regardless ("El bloque se ve aunque no haya llamadas de Marypili").
 */
export function AssistantReportHangupsBlock({ hangups }: { hangups: AssistantReportHangups }) {
  const t = useTranslations("callcenter.assistantReport");
  const format = useFormatter();

  return (
    <Panel title={t("hangupsTitle")}>
      {hangups.callers.length === 0 ? (
        <EmptyState>{t("hangupsEmpty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("colCaller")}</Th>
              <Th right>{t("colAttempts")}</Th>
              <Th>{t("colLastAttempt")}</Th>
              <Th>{t("evaluation.colEvaluation")}</Th>
            </>
          }
        >
          {hangups.callers.map((caller) => (
            <tr key={caller.number} className={caller.hangupPattern === "repeat_quick_hangup" ? "bg-destructive/5" : undefined}>
              <Td>
                <div className="font-medium tabular-nums">{formatLineNumber(caller.number)}</div>
                {caller.patientName && (
                  <div className="text-xs text-muted-foreground">
                    {caller.patientName}
                    {caller.patientRecord ? ` #${caller.patientRecord}` : ""}
                  </div>
                )}
              </Td>
              <Td className="text-right tabular-nums">{caller.attempts}</Td>
              <Td className="tabular-nums whitespace-nowrap">{format.dateTime(new Date(caller.lastAt), "time")}</Td>
              <Td>
                <HangupBadge pattern={caller.hangupPattern} count={caller.quickHangups} />
              </Td>
            </tr>
          ))}
        </RecordTable>
      )}
    </Panel>
  );
}
