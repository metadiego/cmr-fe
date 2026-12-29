"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowTurnForwardIcon, Call02Icon } from "@hugeicons/core-free-icons";

import {
  postSwitchboardChange,
  type ThreeCxSwitchboard,
  type SwitchboardThreeCxLineState,
} from "@/lib/api/callcenter-switchboards";
import { switchboardHumanLabel, switchboardLineLabelKey } from "@/lib/comunicaciones/switchboard";
import { formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { toastError } from "@/lib/api/errors";
import type { CallcenterChannel } from "@/lib/api/callcenter";
import { Panel } from "@/components/kit/panel";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/kit/field";

// The 3CX's own per-line card (cmr-be PR #1005, handoff-switchboard-3cx.md §2-3): unlike the UCM
// (`SwitchboardLineCard`), a posted change here comes back ALREADY finished — `done` or `failed` in
// the same response, never `pending` — so there is no polling, no "Aplicando…" chip, just a toast and
// an immediate `onChanged()`. No ring groups, office hours or holidays exist on a 3CX central.
export function SwitchboardThreeCxLineCard({
  switchboard,
  line,
  channels,
  onChanged,
}: {
  switchboard: ThreeCxSwitchboard;
  line: SwitchboardThreeCxLineState;
  channels: readonly CallcenterChannel[];
  onChanged: () => void;
}) {
  const t = useTranslations("callcenter.switchboard");
  const tRoot = useTranslations();
  const [busy, setBusy] = React.useState(false);
  const [seconds, setSeconds] = React.useState(String(line.ringSeconds));

  const labelKey = switchboardLineLabelKey(line.number, channels);
  const name = labelKey && tRoot.has(labelKey) ? tRoot(labelKey) : formatLineNumber(line.number);

  async function toggleForward(enabled: boolean) {
    setBusy(true);
    try {
      const change = await postSwitchboardChange(switchboard.pbx, "line_forward", { lineId: line.lineId, enabled });
      if (change.status === "failed") toast.error(t("applyFailed", { error: change.error ?? "" }));
      else toast.success(t("threeCxChangeApplied"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(false);
    }
  }

  async function saveSeconds() {
    const n = Number(seconds);
    if (!Number.isInteger(n) || n < 5 || n > 120 || n === line.ringSeconds) {
      setSeconds(String(line.ringSeconds));
      return;
    }
    setBusy(true);
    try {
      const change = await postSwitchboardChange(switchboard.pbx, "line_ring_seconds", { lineId: line.lineId, seconds: n });
      if (change.status === "failed") {
        toast.error(t("applyFailed", { error: change.error ?? "" }));
        setSeconds(String(line.ringSeconds));
      } else {
        toast.success(t("threeCxChangeApplied"));
      }
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
      setSeconds(String(line.ringSeconds));
    } finally {
      setBusy(false);
    }
  }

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
        <p className="text-xs text-muted-foreground">
          {t("threeCxQueue", { number: line.queueNumber, name: switchboardHumanLabel(line.name) })}
        </p>

        <div className="space-y-1 rounded-lg border bg-muted/30 px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HugeiconsIcon icon={ArrowTurnForwardIcon} className="size-4 shrink-0 text-muted-foreground" />
              <label htmlFor={`sw-3cx-forward-${line.lineId}`} className="text-sm font-medium">
                {t("forwardLabelThreeCx")}
              </label>
            </div>
            <Switch
              id={`sw-3cx-forward-${line.lineId}`}
              checked={line.forward.enabled}
              disabled={busy}
              onCheckedChange={toggleForward}
            />
          </div>
          <p className="pl-6 text-xs text-muted-foreground">{t("forwardDestinationLabel", { destination: line.forward.destination })}</p>
        </div>

        <Field label={t("secondsLabel")} htmlFor={`sw-3cx-seconds-${line.lineId}`}>
          <Input
            id={`sw-3cx-seconds-${line.lineId}`}
            type="number"
            min={5}
            max={120}
            step={1}
            className="w-24"
            value={seconds}
            disabled={busy}
            onChange={(e) => setSeconds(e.target.value)}
            onBlur={saveSeconds}
          />
        </Field>
      </div>
    </Panel>
  );
}
