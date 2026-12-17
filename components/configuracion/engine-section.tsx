"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";

import {
  listComparisons,
  listEngines,
  setEngine,
  startComparison,
  type AvailabilityEngine,
  type CenterEngine,
  type ComparisonRun,
} from "@/lib/api/availability-engine";
import { parseDayUTC } from "@/lib/format/fecha";
import { shouldPoll } from "@/lib/resources/engine-compare";
import { useCan } from "@/hooks/use-can";
import { useResource } from "@/hooks/use-resource";
import type { CentroPantalla } from "@/hooks/use-centro-pantalla";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { ComparisonReportView } from "@/components/configuracion/comparison-report";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export const ENGINE_COMPARE = "resources.engine.compare";
export const ENGINE_SWITCH = "resources.engine.switch";
const DAYS = Array.from({ length: 14 }, (_, i) => i + 1);
const POLL_MS = 3000;

// «Engine» tab of Configuración › Recursos (handoff therapy-availability-compare-and-switch-handoff.md):
// which availability engine each center runs and its switch, then the comparisons of the center picked
// on screen and the report of one run. Switching to `new` answers 428 with the latest run's surprises:
// the shared dialog (confirm-action-host) says them and links back here with ?run=.
export function EngineSection({ estado, initialRun }: { estado: CentroPantalla; initialRun?: string | null }) {
  const { can } = useCan();
  const canCompare = can(ENGINE_COMPARE);
  const centerName = (id: string) => estado.centros.find((c) => c.id === id)?.name ?? id;
  const [runId, setRunId] = React.useState<string | null>(initialRun ?? null);
  // A new ?run= while the screen is open (the switch dialog's link) opens that run.
  const [seenRun, setSeenRun] = React.useState(initialRun);
  if (initialRun !== seenRun) {
    setSeenRun(initialRun);
    setRunId(initialRun ?? null);
  }
  return (
    <div className="space-y-6">
      <EnginesPanel centerName={centerName} canSwitch={can(ENGINE_SWITCH)} />
      {canCompare && estado.centroActivo && (
        <RunsPanel key={estado.centroActivo} centerId={estado.centroActivo} centerName={centerName(estado.centroActivo)} runId={runId} onOpen={setRunId} />
      )}
    </div>
  );
}

function EnginesPanel({ centerName, canSwitch }: { centerName: (id: string) => string; canSwitch: boolean }) {
  const t = useTranslations("resources.engineScreen");
  const engines = useResource<CenterEngine[]>(() => listEngines(null), []);
  const confirm = useConfirm();
  const sw = useSubmit((centerId: string, engine: AvailabilityEngine) => setEngine(centerId, engine), {
    onSuccess: (r) => {
      toast.success(t("switched", { center: centerName(r.centerId), engine: t(`engine.${r.engine}`) }));
      engines.refresh();
    },
  });
  async function toOld(centerId: string) {
    const ok = await confirm({ title: t("toOldTitle", { center: centerName(centerId) }), description: t("toOldBody"), confirmLabel: t("toOld") });
    if (ok) await sw.submit(centerId, "old");
  }

  return (
    <Panel title={t("enginesTitle")} description={t("enginesDescription")}>
      {engines.state.kind === "loading" ? (
        <LoadingPanel rows={2} />
      ) : engines.state.kind === "fail" ? (
        <div className="p-5"><ErrorState message={engines.state.message} /></div>
      ) : engines.state.data.length === 0 ? (
        <EmptyState>{t("noCenters")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("colCenter")}</Th>
              <Th>{t("colEngine")}</Th>
              {canSwitch && <Th><span className="sr-only">{t("colActions")}</span></Th>}
            </>
          }
        >
          {engines.state.data.map((e) => (
            <tr key={e.centerId}>
              <Td>{centerName(e.centerId)}</Td>
              <Td>{t(`engine.${e.engine}`)}</Td>
              {canSwitch && (
                <Td className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={t("colActions")} title={t("colActions")} disabled={sw.submitting}>
                        <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {e.engine === "old" ? (
                        <DropdownMenuItem onSelect={() => sw.submit(e.centerId, "new")}>{t("toNew")}</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => toOld(e.centerId)}>{t("toOld")}</DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </Td>
              )}
            </tr>
          ))}
        </RecordTable>
      )}
    </Panel>
  );
}

function RunsPanel({
  centerId,
  centerName,
  runId,
  onOpen,
}: {
  centerId: string;
  centerName: string;
  runId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const t = useTranslations("resources.engineScreen");
  const format = useFormatter();
  const runs = useResource<ComparisonRun[]>(() => listComparisons(centerId), [centerId]);
  const [days, setDays] = React.useState("14");
  const list = runs.state.kind === "ok" ? runs.state.data : [];
  const polling = shouldPoll(list);
  const { refresh } = runs;
  React.useEffect(() => {
    if (!polling) return;
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [polling, refresh]);

  const start = useSubmit(() => startComparison(centerId, Number(days)), {
    successMessage: t("started"),
    onSuccess: (created) => {
      if (created[0]) onOpen(created[0].id);
      refresh();
    },
  });
  const day = (iso: string) => {
    const d = parseDayUTC(iso);
    return d ? format.dateTime(d, "dayMonth") : iso;
  };
  const open = list.find((r) => r.id === runId) ?? null;

  return (
    <>
      <Panel
        title={t("runsTitle", { center: centerName })}
        description={t("runsDescription")}
        actions={
          <>
            <label htmlFor="compare-days" className="text-xs font-medium text-muted-foreground">{t("days")}</label>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger id="compare-days" size="sm" className="h-8 w-20 tabular-nums"><SelectValue /></SelectTrigger>
              <SelectContent>{DAYS.map((d) => <SelectItem key={d} value={String(d)}>{d}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="sm" onClick={() => start.submit()} disabled={start.submitting || polling}>{t("start")}</Button>
          </>
        }
      >
        {runs.state.kind === "loading" ? (
          <LoadingPanel rows={2} />
        ) : runs.state.kind === "fail" ? (
          <div className="p-5"><ErrorState message={runs.state.message} /></div>
        ) : list.length === 0 ? (
          <EmptyState>{t("noRuns")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colStarted")}</Th>
                <Th>{t("colRange")}</Th>
                <Th>{t("colStatus")}</Th>
                <Th right>{t("colDifferences")}</Th>
                <Th right>{t("colExpected")}</Th>
                <Th right>{t("colSurprises")}</Th>
                <Th><span className="sr-only">{t("open")}</span></Th>
              </>
            }
          >
            {list.map((r) => (
              <tr key={r.id} className={cn(r.id === runId && "bg-muted/60")}>
                <Td className="whitespace-nowrap tabular-nums">{format.dateTime(new Date(r.startedAt), "dateAndTime")}</Td>
                <Td className="whitespace-nowrap tabular-nums">{day(r.fromDate)} – {day(r.toDate)}</Td>
                <Td><StatusBadge kind="comparisonRun" value={r.status} /></Td>
                <Td className="text-right tabular-nums">{r.status === "done" ? r.differences : "—"}</Td>
                <Td className="text-right tabular-nums">{r.status === "done" ? r.expected : "—"}</Td>
                <Td className={cn("text-right font-medium tabular-nums", r.status === "done" && r.surprises > 0 && "text-destructive")}>
                  {r.status === "done" ? r.surprises : "—"}
                </Td>
                <Td className="text-right">
                  <Button variant="outline" size="sm" onClick={() => onOpen(r.id)}>{t("open")}</Button>
                </Td>
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>
      {runId && (
        <ComparisonReportView key={`${runId}:${open?.status ?? ""}`} runId={runId} centerId={centerId} onClose={() => onOpen(null)} />
      )}
    </>
  );
}
