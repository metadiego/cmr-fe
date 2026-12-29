"use client";

import { useTranslations } from "next-intl";

import type { CallHandledBy } from "@/lib/api/callcenter";
import type { CallLineCount } from "@/lib/comunicaciones/calls-page-stats";
import { formatMinSec, lineLabel } from "@/lib/comunicaciones/callcenter-dashboard";
import { isSparseCard, isZeroCard } from "@/lib/comunicaciones/callcenter-rate";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";

const HANDLED_BY_ORDER: readonly CallHandledBy[] = ["assistant", "assistant_then_human", "human", "nobody"];
const HANDLED_BY_TOKEN: Record<CallHandledBy, string> = {
  assistant: "bg-info-foreground",
  assistant_then_human: "bg-primary/70",
  human: "bg-success-foreground",
  nobody: "bg-muted-foreground",
};

// One proportion bar per line card: the owner's own ask (handoff §1) — "barra apilada: Marypili sola
// / Marypili→persona / persona / nadie" — so a manager sees at a glance how much of a line's traffic
// Marypili is absorbing on her own vs. handing off vs. a human taking it from the start.
function HandledByBar({ handledBy, total }: { handledBy: Record<CallHandledBy, number>; total: number }) {
  const t = useTranslations("callcenter");
  if (total === 0) return null;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
      {HANDLED_BY_ORDER.map((k) => {
        const count = handledBy[k] ?? 0;
        if (count === 0) return null;
        return (
          <Tooltip key={k} content={`${t(`handledBy.${k}`)}: ${count}`} style={{ width: `${(count / total) * 100}%` }}>
            <div className={cn("size-full", HANDLED_BY_TOKEN[k])} />
          </Tooltip>
        );
      })}
    </div>
  );
}

// A card per line of ours (cmr-be #897 §1) — the screen's new primary axis, central (pbx)
// now secondary. `internal` gets its own visually distinct card from the caller (muted tone), it is
// never folded in with the customer lines.
export function CallcenterLineCard({ line, minCallsForRate, internal }: { line: CallLineCount; minCallsForRate: number; internal?: boolean }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const label = lineLabel(line, tRoot.has, tRoot);

  if (isZeroCard(line)) {
    return (
      <div className={cn("rounded-xl border bg-card p-4 shadow-xs", internal ? "opacity-60" : "opacity-40")}>
        <p className="truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">0</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2 rounded-xl border p-4 shadow-xs", internal ? "bg-muted/30" : "bg-card")}>
      <p className="truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{line.total}</p>
      <p className="text-xs text-muted-foreground">
        {isSparseCard(line) ? (
          t("answerRateSparseTooltip", { min: minCallsForRate })
        ) : (
          <Tooltip content={t("kpiMissedTooltip")}>
            <span>
              {t("cardBreakdown", { answered: line.answered, missed: line.unresolved, rate: line.answerRate ?? 0 })}
              {line.recovered > 0 && <span className="ml-1">{t("colRecovered", { count: line.recovered })}</span>}
            </span>
          </Tooltip>
        )}
      </p>
      {!internal && <HandledByBar handledBy={line.handledBy} total={line.total} />}
      {line.avgTalkSeconds > 0 && <p className="text-[11px] text-muted-foreground">{t("kpiAvgTalk")}: {formatMinSec(line.avgTalkSeconds)}</p>}
    </div>
  );
}
