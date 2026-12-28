"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getSwitchboardChanges,
  listSwitchboards,
  type Switchboard,
  type SwitchboardChange,
} from "@/lib/api/callcenter-switchboards";
import { listCallcenterChannels } from "@/lib/api/callcenter";
import {
  isSwitchboardStateStale,
  switchboardAgentDot,
  switchboardChangeInFlight,
  switchboardMinutesSince,
} from "@/lib/comunicaciones/switchboard";
import { apiErrorLabel } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ErrorState, LoadingPanel } from "@/components/kit/panel";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShellCrumb } from "@/components/shell-crumb";
import { cn } from "@/lib/utils";
import { SwitchboardLineCard } from "@/components/comunicaciones/callcenter/switchboard-line-card";
import { SwitchboardOfficeHours } from "@/components/comunicaciones/callcenter/switchboard-office-hours";
import { SwitchboardHolidays } from "@/components/comunicaciones/callcenter/switchboard-holidays";
import { SwitchboardHistoryPanel } from "@/components/comunicaciones/callcenter/switchboard-history-panel";
import { SwitchboardSettingsTab } from "@/components/comunicaciones/callcenter/switchboard-settings-tab";

const POLL_MS = 4000;

const DOT_CLASS: Record<string, string> = {
  green: "bg-success-foreground",
  amber: "bg-warning-foreground",
  red: "bg-destructive",
};

// "Desvío de la central" (cmr-be PR #981, handoff-control-desvio-central.md): the PBX is never
// touched directly — every write here queues a `pending` change for an on-prem agent to apply and
// report back, normally within 10-20s. NEVER tested with live writes in production (the handoff is
// explicit: the owner certifies with a real call); verified only via the toolchain.
export default function SwitchboardPage() {
  const t = useTranslations("callcenter.switchboard");
  const tCc = useTranslations("callcenter");
  const tRoot = useTranslations();
  const { can, ready } = useCan();
  const canManage = can("callcenter.switchboard.manage");

  const { state: boardsState, reload: reloadBoards } = useResource(() => listSwitchboards(), []);
  const { state: channelsState } = useResource(() => listCallcenterChannels(), []);
  const boards = boardsState.kind === "ok" ? boardsState.data : [];
  const channels = channelsState.kind === "ok" ? channelsState.data : [];

  // No separate "pending pick" state to sync via an effect: an explicit pick overrides, otherwise the
  // first loaded board is the default — both read straight off `boards`, nothing to reset in sync.
  const [pbxOverride, setPbxOverride] = React.useState<string | null>(null);
  const pbx = pbxOverride ?? boards[0]?.pbx ?? null;
  const board: Switchboard | null = boards.find((b) => b.pbx === pbx) ?? null;

  const [changes, setChanges] = React.useState<SwitchboardChange[]>([]);
  const shownFailed = React.useRef<Set<string>>(new Set());
  const reloadChanges = React.useCallback(() => {
    if (!pbx) return;
    getSwitchboardChanges(pbx)
      .then((cs) => {
        setChanges(cs);
        for (const c of cs) {
          if (c.status === "failed" && !shownFailed.current.has(c.id)) {
            shownFailed.current.add(c.id);
            toast.error(t("applyFailed", { error: c.error ?? "" }));
          }
        }
      })
      .catch(() => {});
  }, [pbx, t]);

  React.useEffect(() => {
    shownFailed.current = new Set();
    reloadChanges();
  }, [pbx, reloadChanges]);

  const anyInFlight = changes.some(switchboardChangeInFlight);
  const prevInFlight = React.useRef(anyInFlight);
  React.useEffect(() => {
    if (prevInFlight.current && !anyInFlight) reloadBoards();
    prevInFlight.current = anyInFlight;
  }, [anyInFlight, reloadBoards]);

  React.useEffect(() => {
    if (!anyInFlight) return;
    const id = setInterval(reloadChanges, POLL_MS);
    return () => clearInterval(id);
  }, [anyInFlight, reloadChanges]);

  function onChanged() {
    reloadChanges();
  }

  if (!ready) return null;
  if (!canManage) {
    return <PageContainer className="text-center text-sm text-muted-foreground">{t("noPermission")}</PageContainer>;
  }

  return (
    <PageContainer>
      <ShellCrumb label={t("title")} parents={[{ label: tCc("title"), href: "/communications/callcenter" }]} />
      <PageHeader title={t("title")} description={t("help")} />

      {boardsState.kind === "loading" && <LoadingPanel rows={4} />}
      {boardsState.kind === "fail" && <ErrorState message={apiErrorLabel(boardsState.error, tRoot)} />}

      {boardsState.kind === "ok" && board && (
        <>
          {boards.length > 1 && (
            <SegmentedControl
              ariaLabel={t("title")}
              value={pbx ?? ""}
              onChange={setPbxOverride}
              options={boards.map((b) => ({ value: b.pbx, label: b.pbx }))}
            />
          )}

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-lg font-semibold">{board.pbx}</span>
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span className={cn("size-2.5 rounded-full", DOT_CLASS[switchboardAgentDot(board.stateReportedAt, new Date())])} />
              {board.stateReportedAt
                ? t("readAgo", { minutes: Math.round(switchboardMinutesSince(board.stateReportedAt, new Date())) })
                : t("neverReported")}
            </span>
          </div>

          {isSwitchboardStateStale(board.stateReportedAt, new Date()) && (
            <p className="rounded-md bg-warning-foreground/10 px-3 py-2 text-sm text-warning-foreground">{t("staleWarning")}</p>
          )}
          {!board.state && (
            <p className="rounded-md bg-warning-foreground/10 px-3 py-2 text-sm text-warning-foreground">{t("stateMissingBanner")}</p>
          )}
          {board.state && !board.state.writesEnabled && (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">{t("writesDisabledBanner")}</p>
          )}

          <Tabs defaultValue="main">
            <TabsList>
              <TabsTrigger value="main">{t("tabMain")}</TabsTrigger>
              <TabsTrigger value="settings">{t("tabSettings")}</TabsTrigger>
            </TabsList>
            <TabsContent value="main" className="grid gap-6 lg:grid-cols-[2fr_1fr]">
              <div className="space-y-6">
                {board.lines.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("linesEmpty")}</p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {board.lines
                      .filter((l) => l.active)
                      .map((line) => (
                        <SwitchboardLineCard
                          key={line.id}
                          switchboard={board}
                          line={line}
                          channels={channels}
                          pendingChanges={changes.filter(switchboardChangeInFlight)}
                          onChanged={onChanged}
                        />
                      ))}
                  </div>
                )}
                <SwitchboardOfficeHours pbx={board.pbx} officeTimes={board.state?.officeTimes ?? []} onChanged={onChanged} />
                <SwitchboardHolidays pbx={board.pbx} holidays={board.state?.holidays ?? []} onChanged={onChanged} />
              </div>
              <SwitchboardHistoryPanel changes={changes} onChanged={onChanged} />
            </TabsContent>
            <TabsContent value="settings">
              <SwitchboardSettingsTab boards={boards} onChanged={reloadBoards} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </PageContainer>
  );
}
