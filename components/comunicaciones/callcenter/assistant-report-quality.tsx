"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import type { AssistantCallToReview, AssistantQualityFlag } from "@/lib/api/callcenter-assistant-report";
import { qualityFlagDetail, qualityFlagTone } from "@/lib/comunicaciones/assistant-quality";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { Panel, EmptyState } from "@/components/kit/panel";

/** One chip per flag: red for a failed tool, amber for the rest; the tooltip says what was seen. */
export function QualityChips({ flags }: { flags: readonly AssistantQualityFlag[] | null }) {
  const t = useTranslations("callcenter.assistantReport.quality");
  const tRoot = useTranslations();
  if (flags === null) return <span className="text-muted-foreground">{t("notChecked")}</span>;
  if (flags.length === 0) return <span className="text-muted-foreground">{t("clean")}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f, i) => {
        const detail = qualityFlagDetail(f);
        const tip = t(`detail.${detail.key}`, detail.params);
        return (
          <Tooltip key={`${f.code}-${i}`} content={tip}>
            <Badge variant={qualityFlagTone(f.code) === "danger" ? "destructive" : "warning"}>
              {tRoot.has(f.labelKey) ? tRoot(f.labelKey) : f.code}
            </Badge>
          </Tooltip>
        );
      })}
    </span>
  );
}

/** «Llamadas a revisar»: every call the quality check flagged, above the table; a row opens the call. */
export function CallsToReviewPanel({
  calls,
  total,
  onOpen,
}: {
  calls: readonly AssistantCallToReview[];
  total: number;
  onOpen: (callId: string) => void;
}) {
  const t = useTranslations("callcenter.assistantReport.quality");
  const format = useFormatter();
  return (
    <Panel title={t("toReviewTitle")} description={t("toReviewHelp")} actions={<Badge variant={total > 0 ? "destructive" : "outline"} className="tabular-nums">{total}</Badge>}>
      {calls.length === 0 ? (
        <EmptyState>{t("toReviewEmpty")}</EmptyState>
      ) : (
        <ul className="divide-y">
          {calls.map((c) => (
            <li key={c.callId}>
              <button
                type="button"
                onClick={() => onOpen(c.callId)}
                className="flex w-full flex-wrap items-center justify-between gap-2 py-2.5 text-left hover:bg-muted/40"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{c.patientName ?? c.callerNumber ?? t("unknownCaller")}</span>
                  <span className="block text-xs tabular-nums text-muted-foreground">
                    {format.dateTime(new Date(c.startedAt), "time")}
                    {c.callerNumber && c.patientName ? ` · ${c.callerNumber}` : ""}
                  </span>
                </span>
                <QualityChips flags={c.flags} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
