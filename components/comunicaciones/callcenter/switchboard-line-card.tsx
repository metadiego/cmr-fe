"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowTurnForwardIcon, Call02Icon, Loading03Icon } from "@hugeicons/core-free-icons";

import {
  postSwitchboardChange,
  type AgentSwitchboard,
  type SwitchboardChange,
  type SwitchboardLine,
  type SwitchboardRingGroupState,
} from "@/lib/api/callcenter-switchboards";
import {
  switchboardChangeTargetsLine,
  switchboardChangeTargetsRingGroup,
  switchboardHumanLabel,
  switchboardLineLabelKey,
  switchboardLineUnavailable,
  switchboardPendingChange,
  switchboardRingGroupSeconds,
} from "@/lib/comunicaciones/switchboard";
import { formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { toastError } from "@/lib/api/errors";
import type { CallcenterChannel } from "@/lib/api/callcenter";
import { Panel } from "@/components/kit/panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/kit/field";

// One card per physical line (cmr-be #981, handoff-control-desvio-central.md): a line's own metadata
// (`switchboard.lines`) plus what the PBX reports RIGHT NOW for it (`switchboard.state.lines`, matched
// by `lineId === line.id`). A write never shows as applied until the office agent's own history entry
// says `done` — the parent polls `changes` and passes the still-in-flight ones down here.
export function SwitchboardLineCard({
  switchboard,
  line,
  channels,
  pendingChanges,
  onChanged,
}: {
  switchboard: AgentSwitchboard;
  line: SwitchboardLine;
  channels: readonly CallcenterChannel[];
  pendingChanges: readonly SwitchboardChange[];
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  const tRoot = useTranslations();
  const [busy, setBusy] = React.useState(false);

  const liveLine = switchboard.state?.lines.find((l) => l.lineId === line.id) ?? null;
  const lineUnavailable = switchboardLineUnavailable(liveLine);
  const labelKey = switchboardLineLabelKey(line.number, channels);
  const name = labelKey && tRoot.has(labelKey) ? tRoot(labelKey) : formatLineNumber(line.number);

  const linePending = switchboardPendingChange(pendingChanges, (c) => switchboardChangeTargetsLine(c, line.id));
  const ringGroup = liveLine?.ringGroup ?? null;
  const ringGroupStateRaw = ringGroup ? (switchboard.state?.ringGroups.find((g) => g.ringGroup === ringGroup) ?? null) : null;
  // Only render the seconds field once the report actually included a number (not an error-only one).
  const ringGroupState = switchboardRingGroupSeconds(ringGroupStateRaw) !== null ? ringGroupStateRaw : null;
  const secondsPending = ringGroup ? switchboardPendingChange(pendingChanges, (c) => switchboardChangeTargetsRingGroup(c, ringGroup)) : null;

  async function toggleForward(enabled: boolean) {
    setBusy(true);
    try {
      await postSwitchboardChange(switchboard.pbx, "line_forward", { lineId: line.id, enabled });
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(false);
    }
  }

  async function changeRingGroup(value: string) {
    setBusy(true);
    try {
      await postSwitchboardChange(switchboard.pbx, "line_ring_group", { lineId: line.id, ringGroup: value });
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(false);
    }
  }

  const applying = !!linePending || !!secondsPending;

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <HugeiconsIcon icon={Call02Icon} className="size-4 text-muted-foreground" />
          {name}
        </span>
      }
      actions={
        <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs tabular-nums text-muted-foreground">
          {formatLineNumber(line.number)}
        </span>
      }
    >
      <div className="space-y-4 px-5 py-4">
        {liveLine?.error && (
          <Alert variant="destructive">
            <AlertDescription>{liveLine.error}</AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <HugeiconsIcon icon={ArrowTurnForwardIcon} className="size-4 shrink-0 text-muted-foreground" />
            <label htmlFor={`sw-forward-${line.id}`} className="text-sm font-medium">
              {t("forwardLabel")}
            </label>
          </div>
          <div className="flex items-center gap-2">
            {applying && (
              <Badge variant="info" className="gap-1">
                <HugeiconsIcon icon={Loading03Icon} className="size-3 animate-spin" />
                {t("applying")}
              </Badge>
            )}
            <Switch
              id={`sw-forward-${line.id}`}
              checked={liveLine?.forward?.enabled ?? false}
              disabled={busy || lineUnavailable}
              onCheckedChange={toggleForward}
            />
          </div>
        </div>

        <div className="space-y-3 rounded-lg border p-3">
          <Field label={t("ringGroupLabel")} htmlFor={`sw-ringgroup-${line.id}`}>
            <Select value={ringGroup ?? undefined} disabled={busy || lineUnavailable} onValueChange={changeRingGroup}>
              <SelectTrigger id={`sw-ringgroup-${line.id}`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(switchboard.state?.ringGroups ?? []).map((g) => (
                  <SelectItem key={g.ringGroup} value={g.ringGroup}>
                    {g.name ? `${switchboardHumanLabel(g.name)} (${g.ringGroup})` : g.ringGroup}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {ringGroup && ringGroupState && (
            <SwitchboardSecondsField
              key={ringGroup}
              pbx={switchboard.pbx}
              ringGroup={ringGroup}
              ringGroupState={ringGroupState}
              lineId={line.id}
              onChanged={onChanged}
            />
          )}
        </div>
      </div>
    </Panel>
  );
}

// Keyed on `ringGroup` by the caller: switching the line's ring group remounts this (fresh initial
// seconds for the newly selected group) without needing an effect to re-sync local state.
function SwitchboardSecondsField({
  pbx,
  ringGroup,
  ringGroupState,
  lineId,
  onChanged,
}: {
  pbx: string;
  ringGroup: string;
  ringGroupState: SwitchboardRingGroupState;
  lineId: string;
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  const tRoot = useTranslations();
  const [seconds, setSeconds] = React.useState(String(ringGroupState.seconds));
  const [busy, setBusy] = React.useState(false);

  async function save() {
    const n = Number(seconds);
    if (!Number.isInteger(n) || n < 5 || n > 120 || n === ringGroupState.seconds) return;
    setBusy(true);
    try {
      await postSwitchboardChange(pbx, "ring_group_seconds", { ringGroup, seconds: n });
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Field label={t("secondsLabel")} htmlFor={`sw-seconds-${lineId}`}>
      <Input
        id={`sw-seconds-${lineId}`}
        type="number"
        min={5}
        max={120}
        step={1}
        className="w-24"
        value={seconds}
        disabled={busy}
        onChange={(e) => setSeconds(e.target.value)}
        onBlur={save}
      />
    </Field>
  );
}
