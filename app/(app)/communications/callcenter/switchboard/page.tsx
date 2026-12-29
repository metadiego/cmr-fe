"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, AntennaIcon, InformationCircleIcon } from "@hugeicons/core-free-icons";

import {
  getSwitchboardChanges,
  listSwitchboards,
  refreshSwitchboardState,
  type Switchboard,
  type SwitchboardChange,
} from "@/lib/api/callcenter-switchboards";
import { ApiError } from "@/lib/api/types";
import { listCallcenterChannels } from "@/lib/api/callcenter";
import {
  isSwitchboardStateStale,
  switchboardAgentDot,
  switchboardChangeInFlight,
  switchboardMinutesSince,
  type SwitchboardAgentDot,
} from "@/lib/comunicaciones/switchboard";
import { apiErrorLabel, toastError } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ErrorState, LoadingPanel } from "@/components/kit/panel";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShellCrumb } from "@/components/shell-crumb";
import { SwitchboardLineCard } from "@/components/comunicaciones/callcenter/switchboard-line-card";
import { SwitchboardThreeCxLineCard } from "@/components/comunicaciones/callcenter/switchboard-threecx-line-card";
import { SwitchboardOfficeHours } from "@/components/comunicaciones/callcenter/switchboard-office-hours";
import { SwitchboardHolidays } from "@/components/comunicaciones/callcenter/switchboard-holidays";
import { SwitchboardHistoryPanel } from "@/components/comunicaciones/callcenter/switchboard-history-panel";
import { SwitchboardSettingsTab } from "@/components/comunicaciones/callcenter/switchboard-settings-tab";

const POLL_MS = 4000;
const THREECX_NOT_CONFIGURED = "callcenter.switchboard.threecx_not_configured";

const AGENT_TONE: Record<SwitchboardAgentDot, "success" | "warning" | "destructive"> = {
  green: "success",
  amber: "warning",
  red: "destructive",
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

  // The pbx this notice belongs to, or null — comparing against the current `pbx` below means
  // switching boards clears it for free, with no reset-on-pbx-change effect needed.
  const [threeCxNotConfiguredFor, setThreeCxNotConfiguredFor] = React.useState<string | null>(null);
  const [refreshingState, setRefreshingState] = React.useState(false);

  React.useEffect(() => {
    shownFailed.current = new Set();
    reloadChanges();
  }, [pbx, reloadChanges]);

  // 3CX only: re-reads the cloud PBX now instead of waiting for the backend's own poll (cmr-be PR
  // #1005). Not a `postSwitchboardChange` — there's no `changes` entry for a state refresh, so
  // `reloadBoards()` directly rather than `onChanged()`/`reloadChanges()`.
  async function refreshThreeCxState() {
    if (!pbx) return;
    setRefreshingState(true);
    try {
      await refreshSwitchboardState(pbx);
      setThreeCxNotConfiguredFor(null);
      toast.success(t("refreshStateSuccess"));
      reloadBoards();
    } catch (err) {
      if (err instanceof ApiError && err.labelKey === THREECX_NOT_CONFIGURED) setThreeCxNotConfiguredFor(pbx);
      else toastError(err, tRoot);
    } finally {
      setRefreshingState(false);
    }
  }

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
          <div className="relative overflow-hidden rounded-xl border bg-gradient-to-br from-primary/10 via-primary/5 to-transparent px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary ring-2 ring-primary/25 ring-offset-2 ring-offset-background">
                  <HugeiconsIcon icon={AntennaIcon} className="size-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-primary/80">{t("eyebrow")}</span>
                  <h2 className="truncate text-xl font-semibold tracking-tight">{board.pbx}</h2>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {boards.length > 1 && (
                  <SegmentedControl
                    ariaLabel={t("title")}
                    value={pbx ?? ""}
                    onChange={setPbxOverride}
                    options={boards.map((b) => ({ value: b.pbx, label: b.pbx }))}
                  />
                )}
                <div className="flex items-center gap-2">
                  <Badge variant={AGENT_TONE[switchboardAgentDot(board.stateReportedAt, new Date())]}>
                    {t(`agentStatus.${switchboardAgentDot(board.stateReportedAt, new Date())}`)}
                  </Badge>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {board.stateReportedAt
                      ? t("readAgo", { minutes: Math.round(switchboardMinutesSince(board.stateReportedAt, new Date())) })
                      : t("neverReported")}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {isSwitchboardStateStale(board.stateReportedAt, new Date()) && (
              <Alert variant="warning">
                <HugeiconsIcon icon={Alert02Icon} />
                <AlertDescription>{t("staleWarning")}</AlertDescription>
              </Alert>
            )}
            {!board.state && (
              <Alert variant="warning">
                <HugeiconsIcon icon={Alert02Icon} />
                <AlertDescription>{t("stateMissingBanner")}</AlertDescription>
              </Alert>
            )}
            {board.driver === "agent" && board.state && !board.state.writesEnabled && (
              <Alert variant="info">
                <HugeiconsIcon icon={InformationCircleIcon} />
                <AlertDescription>{t("writesDisabledBanner")}</AlertDescription>
              </Alert>
            )}
            {board.driver === "threecx" && threeCxNotConfiguredFor === pbx && (
              <Alert variant="warning">
                <HugeiconsIcon icon={Alert02Icon} />
                <AlertDescription>{t("threecx_not_configured")}</AlertDescription>
              </Alert>
            )}
          </div>

          <Tabs defaultValue="main">
            <TabsList>
              <TabsTrigger value="main">{t("tabMain")}</TabsTrigger>
              <TabsTrigger value="settings">{t("tabSettings")}</TabsTrigger>
            </TabsList>
            <TabsContent value="main" className="grid gap-6 lg:grid-cols-[2fr_1fr]">
              <div className="space-y-6">
                {board.driver === "threecx" ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {board.state?.readAt
                          ? t("readAgo", { minutes: Math.round(switchboardMinutesSince(board.state.readAt, new Date())) })
                          : t("neverReported")}
                      </span>
                      <Button variant="outline" size="sm" disabled={refreshingState} onClick={refreshThreeCxState}>
                        {t("refreshState")}
                      </Button>
                    </div>
                    {(board.state?.lines.length ?? 0) === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("linesEmpty")}</p>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2">
                        {(board.state?.lines ?? []).map((line) => (
                          <SwitchboardThreeCxLineCard
                            key={line.lineId}
                            switchboard={board}
                            line={line}
                            channels={channels}
                            onChanged={onChanged}
                          />
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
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
                    <SwitchboardHolidays
                      pbx={board.pbx}
                      holidays={board.state?.holidays ?? []}
                      holidayCenterId={board.holidayCenterId}
                      hasState={!!board.state}
                      onChanged={onChanged}
                    />
                  </>
                )}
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
