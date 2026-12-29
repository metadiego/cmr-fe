"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon, Undo02Icon } from "@hugeicons/core-free-icons";

import { undoSwitchboardChange, type SwitchboardChange } from "@/lib/api/callcenter-switchboards";
import {
  switchboardChangeScalar,
  switchboardForwardDestinationDetail,
  switchboardPatchSentUnverified,
  switchboardRingSecondsDetail,
  switchboardUndoableChanges,
} from "@/lib/comunicaciones/switchboard";
import { toastError } from "@/lib/api/errors";
import { Panel, EmptyState } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { Button } from "@/components/ui/button";

// "Historial" side panel (handoff §design): who / when / what / before → after / status, and
// "Deshacer" on the `done` entries that haven't themselves been undone. The parent already polls this
// list while anything is in flight; this component only renders it and fires the undo.
export function SwitchboardHistoryPanel({ changes, onChanged }: { changes: readonly SwitchboardChange[]; onChanged: () => void }) {
  const t = useTranslations("callcenter.switchboard");
  const tRoot = useTranslations();
  const format = useFormatter();
  const [undoing, setUndoing] = React.useState<string | null>(null);
  const undoable = switchboardUndoableChanges(changes);

  async function undo(id: string) {
    setUndoing(id);
    try {
      await undoSwitchboardChange(id);
      toast.success(t("historyUndone"));
      onChanged();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setUndoing(null);
    }
  }

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <HugeiconsIcon icon={Clock01Icon} className="size-4 text-muted-foreground" />
          {t("historyTitle")}
        </span>
      }
    >
      {changes.length === 0 ? (
        <EmptyState>{t("historyEmpty")}</EmptyState>
      ) : (
        <ul className="space-y-3 p-4">
          {changes.map((c) => {
            const before = switchboardChangeScalar(c.before);
            const after = switchboardChangeScalar(c.after);
            const ringSeconds = switchboardRingSecondsDetail(c);
            const forwardDest = switchboardForwardDestinationDetail(c);
            return (
              <li key={c.id} className="space-y-1.5 rounded-lg border bg-card p-3 text-sm shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{t.has(`kind.${c.kind}`) ? t(`kind.${c.kind}`) : c.kind}</span>
                  <StatusBadge kind="switchboardChange" value={c.status} />
                </div>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {c.requestedByName ?? "—"} · {format.dateTime(new Date(c.createdAt), "dateAndTime")}
                </p>
                {ringSeconds ? (
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {t("historySeconds", { before: ringSeconds.before, after: ringSeconds.after })}
                  </p>
                ) : forwardDest ? (
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {t("historyDestination", { before: forwardDest.before, after: forwardDest.after })}
                  </p>
                ) : (
                  (before !== null || after !== null) && (
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {t("before")}: <span className="text-foreground">{before ?? "—"}</span>
                      <span className="mx-1">→</span>
                      {t("after")}: <span className="text-foreground">{after ?? "—"}</span>
                    </p>
                  )
                )}
                {c.error &&
                  (switchboardPatchSentUnverified(c) ? (
                    <p className="text-xs text-warning-foreground">{t("historyPatchSentUnverified")}</p>
                  ) : (
                    <p className="text-xs text-destructive">{c.error}</p>
                  ))}
                {undoable.has(c.id) && (
                  <Button variant="outline" size="sm" disabled={undoing === c.id} onClick={() => undo(c.id)}>
                    <HugeiconsIcon icon={Undo02Icon} className="size-3.5" />
                    {t("historyUndo")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
