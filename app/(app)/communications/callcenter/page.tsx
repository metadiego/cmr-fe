"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";

import { getLiveCalls, getPushHealth, listCallcenterChannels, type CallHandledBy } from "@/lib/api/callcenter";
import { getCallsPageReports } from "@/lib/api/calls-report";
import { apiErrorLabel } from "@/lib/api/errors";
import { callsPageStats } from "@/lib/comunicaciones/calls-page-stats";
import { pbxParam, quickRange, rangeDays, type CallcenterPbx, type QuickRangeKind } from "@/lib/comunicaciones/callcenter-dashboard";
import { isCallCenterNoAccess } from "@/lib/comunicaciones/callcenter-access";
import { parseDayUTC } from "@/lib/format/fecha";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { useCitaStream } from "@/hooks/use-cita-stream";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/kit/field";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { LoadingPanel, ErrorState } from "@/components/kit/panel";
import { CallcenterRangePicker, type CallcenterRangeKind } from "@/components/comunicaciones/callcenter/callcenter-range-picker";
import { CallcenterLagBanner } from "@/components/comunicaciones/callcenter/callcenter-lag-banner";
import { CallcenterLivePanel } from "@/components/comunicaciones/callcenter/callcenter-live-panel";
import { CallcenterTodayPanel } from "@/components/comunicaciones/callcenter/callcenter-today-panel";
import { CallcenterPbxSelector } from "@/components/comunicaciones/callcenter/callcenter-pbx-selector";
import { CallcenterStatsSection } from "@/components/comunicaciones/callcenter/callcenter-stats-section";
import { CallcenterCallsTable } from "@/components/comunicaciones/callcenter/callcenter-calls-table";
import { CallcenterMissedReport } from "@/components/comunicaciones/callcenter/callcenter-missed-report";
import { CallcenterRecoveryPanel } from "@/components/comunicaciones/callcenter/callcenter-recovery-panel";

type Section = "recovery" | "calls" | "missed";

function readInitialRange(sp: URLSearchParams): { kind: CallcenterRangeKind; from: string; to: string } {
  const from = sp.get("from");
  const to = sp.get("to");
  if (from && to) return { kind: "custom", from, to };
  return { kind: "today", ...quickRange("today", new Date()) };
}

export default function CallcenterPage() {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can, ready } = useCan();

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = React.useMemo(() => readInitialRange(searchParams), []);
  const [rangeKind, setRangeKind] = React.useState<CallcenterRangeKind>(initial.kind);
  const [customFrom, setCustomFrom] = React.useState(initial.from);
  const [customTo, setCustomTo] = React.useState(initial.to);
  const today = React.useMemo(() => quickRange("today", new Date()), []);
  const { from, to } =
    rangeKind === "custom" ? { from: customFrom, to: customTo } : quickRange(rangeKind as QuickRangeKind, new Date());

  // The chosen range travels in the URL (handoff §1: "el rango elegido va en la URL"), so a reload or
  // a shared link keeps the same window. Quick presets are re-derived from `now` on load, so only a
  // custom range needs to round-trip through the URL.
  React.useEffect(() => {
    const sp = new URLSearchParams(Array.from(searchParams.entries()));
    if (rangeKind === "custom") {
      sp.set("from", from);
      sp.set("to", to);
    } else {
      sp.delete("from");
      sp.delete("to");
    }
    router.replace(`?${sp.toString()}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKind, from, to]);

  function pickRange(kind: CallcenterRangeKind) {
    if (kind === "custom" && rangeKind !== "custom") {
      setCustomFrom(from);
      setCustomTo(to);
    }
    setRangeKind(kind);
  }

  // Default UCM Bayamón (handoff §1): it matches the legacy screen's own count exactly; "Todas" is
  // today's prior combined behaviour. The side panel below follows this same selection (handoff
  // "panel lateral sigue a la central") — it is always "today", unlike the main table above it.
  const [pbx, setPbx] = React.useState<CallcenterPbx>("ucm-bayamon");
  // Handoff "por recuperar" (cmr-be #898): the morning triage list is what staff look at first, so it
  // is both the default section and the first tab, ahead of the general calls/missed views.
  const [section, setSection] = React.useState<Section>("recovery");
  const [refreshKey, setRefreshKey] = React.useState(0);
  // New journey filters (cmr-be #897 §1): `line` is free text (10 digits, or the literals
  // `unknown`/`internal`); `handledBy` narrows to one of the stacked bar's own buckets.
  const [line, setLine] = React.useState("");
  const [handledBy, setHandledBy] = React.useState<CallHandledBy | "all">("all");

  const statsKey = `${from}|${to}|${pbx}|${line}|${handledBy}`;
  const { state: reportsState, refresh: refreshReports } = useResource(
    () => getCallsPageReports({ from, to, pbx: pbxParam(pbx), line: line.trim(), handledBy: handledBy === "all" ? undefined : handledBy }),
    [statsKey],
  );
  // Only for the name of each line: without them the cards show its number.
  const { state: linesState } = useResource(() => listCallcenterChannels(), []);
  const canRankPeople = can("callcenter.missed.assign");
  const stats = React.useMemo(
    () =>
      reportsState.kind === "ok" && linesState.kind !== "loading"
        ? callsPageStats(reportsState.data, linesState.kind === "ok" ? linesState.data : [], canRankPeople)
        : null,
    [reportsState, linesState, canRankPeople],
  );
  const { state: liveState, refresh: refreshLive } = useResource(() => getLiveCalls(null), []);
  const { state: healthState, refresh: refreshHealth } = useResource(() => getPushHealth(null), []);

  // One combined bus (handoff §5): a `llamada` event refreshes every section on screen, debounced ~2s
  // by useCitaStream — the agent sends batches, one refetch per batch, not one per row.
  useCitaStream({
    centroId: null,
    entidad: "llamada",
    path: "/api/v2/callcenter/stream",
    debounceMs: 2000,
    onInvalidate: () => {
      refreshReports();
      refreshLive();
      refreshHealth();
      setRefreshKey((k) => k + 1); // also nudges the calls table's own useResource key
    },
  });
  // cmr-be #852: a second, lighter event for a pure live-state change (ringing→talking, hold toggled)
  // that never touches the CDR — only the live panel needs to refetch, not the whole screen.
  useCitaStream({
    centroId: null,
    entidad: "llamada_en_vivo",
    path: "/api/v2/callcenter/stream",
    debounceMs: 1000,
    onInvalidate: refreshLive,
  });

  if (ready && !can("callcenter.read")) {
    return <PageContainer className="text-center text-sm text-muted-foreground">{t("noPermission")}</PageContainer>;
  }
  // cmr-be be#910: the key held in no center is a 403 on every call-center read; say it once, not per panel.
  if (reportsState.kind === "fail" && isCallCenterNoAccess(reportsState.error)) {
    return (
      <PageContainer>
        <PageHeader title={t("title")} description={t("help")} />
        <ErrorState message={t("no_access")} />
      </PageContainer>
    );
  }

  const health = healthState.kind === "ok" ? healthState.data : [];
  const live = liveState.kind === "ok" ? liveState.data : [];

  // The days the BE answered for, said on screen: a count without its dates misleads (handoff §2).
  const windowText = (() => {
    if (reportsState.kind !== "ok") return null;
    const { from: first, to: last } = reportsState.data.lines;
    const fromDay = parseDayUTC(first);
    const toDay = parseDayUTC(last);
    return t("windowRange", {
      from: fromDay ? format.dateTime(fromDay, "dayMonth") : first,
      to: toDay ? format.dateTime(toDay, "dayMonthYear") : last,
      days: rangeDays(first, last),
    });
  })();

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        description={windowText ?? t("help")}
        actions={
          can("patients.read") && (
            <Button asChild size="sm" variant="outline">
              <Link href="/communications/callcenter/captures">{t("openCaptures")}</Link>
            </Button>
          )
        }
      />

      <CallcenterLagBanner health={health} />

      <CallcenterRangePicker
        kind={rangeKind}
        customFrom={customFrom}
        customTo={customTo}
        onPick={pickRange}
        onCustomFrom={setCustomFrom}
        onCustomTo={setCustomTo}
      />

      <div className="flex flex-wrap items-end gap-4">
        <CallcenterPbxSelector value={pbx} onChange={setPbx} />
        <Field label={t("filterLine")} htmlFor="cc-stats-line" className="w-44">
          <Input id="cc-stats-line" value={line} onChange={(e) => setLine(e.target.value)} />
        </Field>
        <Field label={t("filterHandledBy")} className="w-auto">
          <SegmentedControl
            ariaLabel={t("filterHandledBy")}
            value={handledBy}
            onChange={setHandledBy}
            options={[
              { value: "all", label: t("pbxAll") },
              { value: "assistant", label: t("handledBy.assistant") },
              { value: "assistant_then_human", label: t("handledBy.assistant_then_human") },
              { value: "human", label: t("handledBy.human") },
              { value: "nobody", label: t("handledBy.nobody") },
            ]}
            className="w-auto"
          />
        </Field>
      </div>

      <CallcenterLivePanel calls={live} />

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          {reportsState.kind === "fail" ? (
            <ErrorState message={apiErrorLabel(reportsState.error, tRoot)} />
          ) : stats ? (
            <CallcenterStatsSection
              stats={stats}
              filters={{ from, to, pbx: pbxParam(pbx), line: line.trim() || undefined, handledBy: handledBy === "all" ? undefined : handledBy }}
            />
          ) : (
            <LoadingPanel rows={3} />
          )}

          <SegmentedControl
            ariaLabel={t("sectionAriaLabel")}
            value={section}
            onChange={setSection}
            options={[
              { value: "recovery", label: t("sectionRecovery") },
              { value: "calls", label: t("sectionCalls") },
              { value: "missed", label: t("sectionMissed") },
            ]}
            className="max-w-sm"
          />

          {section === "recovery" && <CallcenterRecoveryPanel refreshKey={refreshKey} />}
          {section === "calls" && (
            <CallcenterCallsTable
              from={from}
              to={to}
              pbx={pbx}
              refreshKey={refreshKey}
              onOpenPatient={(id) => router.push(`/patients/${id}`)}
              onOpenAppointment={(patientId) => router.push(`/patients/${patientId}/appointments`)}
            />
          )}
          {section === "missed" &&
            (stats ? (
              <CallcenterMissedReport report={stats.missed} byHour={stats.byHour} />
            ) : (
              reportsState.kind !== "fail" && <LoadingPanel rows={3} />
            ))}
        </div>

        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <CallcenterTodayPanel from={today.from} pbx={pbx} refreshKey={refreshKey} />
        </div>
      </div>
    </PageContainer>
  );
}
