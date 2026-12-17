"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  EXPECTED_KINDS,
  getComparison,
  listDifferences,
  type ComparisonDifference,
  type ComparisonReport,
  type DecidedBy,
  type DifferencesFilter,
  type EngineWarning,
} from "@/lib/api/availability-engine";
import type { Paginated } from "@/lib/api/types";
import { parseDayUTC } from "@/lib/format/fecha";
import { kindKey } from "@/lib/resources/engine-compare";
import { useResource } from "@/hooks/use-resource";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel, StatGrid, Stat } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const DECIDED_BY: DecidedBy[] = ["pool", "team", "patient", "window", "maxPerPatient", "time", "count", "configuration"];
const ALL = "__all__";
const PAGE = 50;

// The report of one comparison run (handoff therapy-availability-compare-and-switch-handoff.md, «El
// reporte»): totals, what the run does not exercise, the groups as the BE orders them (surprises first),
// and the differences with filters and pages. The screen computes nothing: it reads.
export function ComparisonReportView({ runId, centerId, onClose }: { runId: string; centerId: string; onClose: () => void }) {
  const t = useTranslations("resources.engineScreen");
  const tRoot = useTranslations();
  const format = useFormatter();
  const report = useResource<ComparisonReport>(() => getComparison(runId, centerId), [runId, centerId]);
  const day = (iso: string) => {
    const d = parseDayUTC(iso);
    return d ? format.dateTime(d, "dayMonthYear") : iso;
  };

  if (report.state.kind === "loading") return <Panel><LoadingPanel rows={4} /></Panel>;
  if (report.state.kind === "fail") return <ErrorState message={report.state.message} />;
  const { run, totals, groups, notExercised } = report.state.data;
  const services = [...new Map(groups.flatMap((g) => g.services).map((s) => [s.serviceId, s.serviceSlug])).entries()];

  return (
    <Panel
      title={t("reportTitle", { from: day(run.fromDate), to: day(run.toDate) })}
      actions={<Button variant="ghost" size="sm" onClick={onClose}>{t("close")}</Button>}
    >
      {run.status === "running" ? (
        <EmptyState>{t("runRunning")}</EmptyState>
      ) : run.status === "failed" || run.status === "interrupted" ? (
        <div className="p-5"><ErrorState message={t("runFailed", { error: run.error ?? tRoot(`resources.comparison.status.${run.status}`) })} /></div>
      ) : (
        <>
          <StatGrid>
            <Stat label={t("totalsDifferences")} value={totals.differences} />
            <Stat label={t("totalsExpected")} value={totals.expected} tone="muted" />
            <Stat label={t("totalsSurprises")} value={totals.surprises} tone={totals.surprises > 0 ? "danger" : "primary"} />
            <Stat label={t("totalsWithWarnings")} value={totals.withWarnings} tone="muted" />
          </StatGrid>
          {notExercised.includes("patient") && (
            <p className="border-t px-5 py-2.5 text-sm text-muted-foreground">{t("notExercisedPatient")}</p>
          )}
          {groups.length === 0 ? (
            <div className="border-t"><EmptyState>{t("noDifferences")}</EmptyState></div>
          ) : (
            <>
              <h3 className="border-t px-5 pt-4 pb-2 text-sm font-semibold">{t("groupsTitle")}</h3>
              <RecordTable
                head={
                  <>
                    <Th>{t("colKind")}</Th>
                    <Th>{t("colDecidedBy")}</Th>
                    <Th right>{t("colCount")}</Th>
                    <Th>{t("colServices")}</Th>
                  </>
                }
              >
                {groups.map((g, i) => (
                  <tr key={i} className={cn(g.expectedKind === null && "bg-destructive/5")}>
                    <Td>
                      <div className={cn("font-medium", g.expectedKind === null && "text-destructive")}>
                        {tRoot(`resources.comparison.kindShort.${g.expectedKind ?? "surprise"}`)}
                      </div>
                      <div className="text-xs text-muted-foreground">{tRoot(kindKey(g.expectedKind))}</div>
                    </Td>
                    <Td>{tRoot(`resources.comparison.decidedBy.${g.decidedBy}`)}</Td>
                    <Td className="text-right tabular-nums">{g.count}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {g.services.map((s) => (
                          <Badge key={s.serviceId} variant="outline">{s.serviceSlug} <span className="tabular-nums">· {s.count}</span></Badge>
                        ))}
                      </div>
                    </Td>
                  </tr>
                ))}
              </RecordTable>
              <Differences runId={runId} centerId={centerId} services={services} />
            </>
          )}
        </>
      )}
    </Panel>
  );
}

function Differences({ runId, centerId, services }: { runId: string; centerId: string; services: [string, string][] }) {
  const t = useTranslations("resources.engineScreen");
  const tRoot = useTranslations();
  const format = useFormatter();
  const [filter, setFilter] = React.useState<DifferencesFilter>({ page: 1, limit: PAGE });
  const rows = useResource<Paginated<ComparisonDifference>>(() => listDifferences(runId, filter, centerId), [runId, centerId, filter]);
  const set = (patch: Partial<DifferencesFilter>) => setFilter((f) => ({ ...f, ...patch, page: patch.page ?? 1 }));
  const total = rows.state.kind === "ok" ? rows.state.data.pagination.total : 0;
  const page = filter.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  const reason = (k: string | null) => (k && tRoot.has(k) ? tRoot(k) : k ?? "—");
  const side = (fits: boolean | null, key: string | null, free: number | null) =>
    fits === null ? (key ? reason(key) : t("noJudge")) : fits ? (free != null ? t("fits", { n: free }) : t("fitsNoCount")) : reason(key);
  const warn = (w: EngineWarning) => tRoot(`resources.engineWarning.${w.warning}`, { functions: (w.functions ?? []).join(" + ") });
  const when = (d: ComparisonDifference) => {
    const date = parseDayUTC(d.date);
    return `${date ? format.dateTime(date, "dayWeekdayShort") : d.date} · ${d.time ?? t("wholeService")}`;
  };
  const filterSelect = (id: string, label: string, value: string | undefined, options: [string, string][], onChange: (v: string | undefined) => void) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
        <SelectTrigger id={id} className="h-9 w-52"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("all")}</SelectItem>
          {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="border-t">
      <h3 className="px-5 pt-4 text-sm font-semibold">{t("differencesTitle")}</h3>
      <div className="flex flex-wrap items-end gap-2 px-5 py-3">
        {filterSelect("diff-kind", t("filterKind"), filter.expectedKind,
          [["surprise", tRoot("resources.comparison.kindShort.surprise")], ...EXPECTED_KINDS.map((k) => [k, tRoot(`resources.comparison.kindShort.${k}`)] as [string, string])],
          (v) => set({ expectedKind: v as DifferencesFilter["expectedKind"] }))}
        {filterSelect("diff-decided", t("filterDecidedBy"), filter.decidedBy,
          DECIDED_BY.map((d) => [d, tRoot(`resources.comparison.decidedBy.${d}`)]),
          (v) => set({ decidedBy: v as DecidedBy | undefined }))}
        {filterSelect("diff-service", t("filterService"), filter.serviceId, services, (v) => set({ serviceId: v }))}
      </div>
      {rows.state.kind === "loading" ? (
        <LoadingPanel rows={4} />
      ) : rows.state.kind === "fail" ? (
        <div className="px-5 pb-5"><ErrorState message={rows.state.message} /></div>
      ) : rows.state.data.items.length === 0 ? (
        <EmptyState>{t("noRowsForFilter")}</EmptyState>
      ) : (
        <>
          <RecordTable
            head={
              <>
                <Th>{t("colWhen")}</Th>
                <Th>{t("colService")}</Th>
                <Th>{t("colOld")}</Th>
                <Th>{t("colNew")}</Th>
                <Th>{t("colKind")}</Th>
              </>
            }
          >
            {rows.state.data.items.map((d) => (
              <tr key={d.id}>
                <Td className="whitespace-nowrap tabular-nums">{when(d)}</Td>
                <Td>{d.serviceSlug}</Td>
                <Td>{side(d.oldFits, d.oldReasonKey, d.oldFreeStations)}</Td>
                <Td>
                  {side(d.newFits, d.newReasonKey, d.newFreeStations)}
                  {d.warnings.map((w, i) => <p key={i} className="text-xs text-warning-foreground">{warn(w)}</p>)}
                </Td>
                <Td>
                  <span className={cn(d.expectedKind === null && "font-medium text-destructive")}>
                    {tRoot(`resources.comparison.kindShort.${d.expectedKind ?? "surprise"}`)}
                  </span>
                  <div className="text-xs text-muted-foreground">{tRoot(`resources.comparison.decidedBy.${d.decidedBy}`)}</div>
                </Td>
              </tr>
            ))}
          </RecordTable>
          <div className="flex items-center justify-end gap-2 border-t px-5 py-2.5 text-sm tabular-nums">
            <span className="text-muted-foreground">{tRoot("common.pagination.range", { from: (page - 1) * PAGE + 1, to: Math.min(page * PAGE, total), total })}</span>
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => set({ page: page - 1 })}>{tRoot("common.pagination.prev")}</Button>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => set({ page: page + 1 })}>{tRoot("common.pagination.next")}</Button>
          </div>
        </>
      )}
    </div>
  );
}
