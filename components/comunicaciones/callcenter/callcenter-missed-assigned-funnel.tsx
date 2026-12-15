"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowUp01Icon, UnfoldMoreIcon } from "@hugeicons/core-free-icons";

import { getMissedAssignedFunnel, type MissedAssignedFunnelRow } from "@/lib/api/callcenter-missed-assigned";
import { formatHoursMinutes, funnelRangeIncludesBacklogDay, funnelStepPercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { todayPR } from "@/lib/format/fecha";
import { useResource } from "@/hooks/use-resource";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { DayStepper } from "@/components/kit/day-stepper";

type StepKey = "assigned" | "called" | "answered" | "contacted" | "registered" | "booked";
const STEPS: StepKey[] = ["assigned", "called", "answered", "contacted", "registered", "booked"];

type SortKey = "staffName" | StepKey;
type Sort = { key: SortKey; dir: "asc" | "desc" };

function sortIcon(dir: "asc" | "desc" | null) {
  return dir === "asc" ? ArrowUp01Icon : dir === "desc" ? ArrowDown01Icon : UnfoldMoreIcon;
}

// cmr-be #902, handoff-callcenter-perdidas-bitacora.md §2: manager-only — the caller (the shared
// panel) only mounts this when `showFunnel` (callcenter.missed.assign or callcenter.read) is true, so
// it never fetches for an operator. Day/range default to TODAY per the handoff; a single day picked
// with DayStepper doubles as the "rango corto" it also allows for — a full from/to range picker was
// not asked for and would duplicate DayStepper's own job twice over.
export function CallcenterMissedAssignedFunnel() {
  const t = useTranslations("callcenter");
  const today = todayPR();
  const [day, setDay] = React.useState(today);
  const [sort, setSort] = React.useState<Sort>({ key: "assigned", dir: "desc" });

  const { state } = useResource(() => getMissedAssignedFunnel(day, day, undefined, null), [day]);

  const rows = state.kind === "ok" ? [...state.data.byOperator] : [];
  rows.sort((a, b) => {
    const av = sort.key === "staffName" ? (a.staffName ?? "") : a[sort.key];
    const bv = sort.key === "staffName" ? (b.staffName ?? "") : b[sort.key];
    const cmp = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
    return sort.dir === "asc" ? cmp : -cmp;
  });

  function toggleSort(key: SortKey) {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  }

  return (
    <Panel
      title={t("missed.funnel.title")}
      actions={<DayStepper date={day} today={today} onDate={setDay} size="sm" />}
    >
      <div className="space-y-4 p-5">
        {state.kind === "loading" && <LoadingPanel rows={3} />}
        {state.kind === "fail" && <ErrorState message={state.message} />}
        {state.kind === "ok" && (
          <>
            {funnelRangeIncludesBacklogDay(day, day) && (
              <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{t("missed.funnel.backlog_hint")}</p>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {STEPS.map((key) => {
                const count = state.data.total[key];
                const percent = funnelStepPercent(count, state.data.total.assigned);
                return (
                  <div key={key} className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">{t(`missed.funnel.${key}`)}</p>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(2, Math.min(100, (count / Math.max(1, state.data.total.assigned)) * 100))}%` }}
                      />
                    </div>
                    <p className="flex items-baseline gap-1.5">
                      <span className="text-lg font-semibold tabular-nums">{count}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{percent == null ? "—" : `${percent}%`}</span>
                    </p>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-muted-foreground">
              {t("missed.funnel.first_call")}: <span className="font-medium text-foreground">{formatHoursMinutes(state.data.total.minutesToFirstCall.median)}</span>
            </p>

            {rows.length > 0 && (
              <RecordTable
                head={
                  <>
                    <SortableTh label={t("missed.colAssignee")} active={sort.key === "staffName"} dir={sort.key === "staffName" ? sort.dir : null} onClick={() => toggleSort("staffName")} />
                    {STEPS.map((key) => (
                      <SortableTh key={key} right label={t(`missed.funnel.${key}`)} active={sort.key === key} dir={sort.key === key ? sort.dir : null} onClick={() => toggleSort(key)} />
                    ))}
                    <Th right>{t("missed.funnel.first_call")}</Th>
                  </>
                }
              >
                {rows.map((row: MissedAssignedFunnelRow) => (
                  <tr key={row.staffId ?? row.staffName}>
                    <Td>{row.staffName ?? <span className="text-muted-foreground">{t("unassigned")}</span>}</Td>
                    {STEPS.map((key) => (
                      <Td key={key} className="text-right tabular-nums">{row[key]}</Td>
                    ))}
                    <Td className="text-right tabular-nums">{formatHoursMinutes(row.minutesToFirstCall.median)}</Td>
                  </tr>
                ))}
              </RecordTable>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

function SortableTh({ label, right, active, dir, onClick }: { label: string; right?: boolean; active: boolean; dir: "asc" | "desc" | null; onClick: () => void }) {
  return (
    <Th right={right}>
      <button
        type="button"
        onClick={onClick}
        className={cn("inline-flex items-center gap-1 hover:text-primary", active && "text-foreground")}
      >
        {label}
        <HugeiconsIcon icon={sortIcon(dir)} strokeWidth={2} className={cn("size-3.5", dir ? "text-foreground" : "text-muted-foreground/60")} />
      </button>
    </Th>
  );
}
