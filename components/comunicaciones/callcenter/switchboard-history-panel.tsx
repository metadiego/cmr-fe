"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { toast } from "sonner";

import { undoSwitchboardChange, type SwitchboardChange } from "@/lib/api/callcenter-switchboards";
import { switchboardUndoableChanges } from "@/lib/comunicaciones/switchboard";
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
    <Panel title={t("historyTitle")}>
      {changes.length === 0 ? (
        <EmptyState>{t("historyEmpty")}</EmptyState>
      ) : (
        <ul className="space-y-3">
          {changes.map((c) => (
            <li key={c.id} className="space-y-1 rounded-lg border p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{t.has(`kind.${c.kind}`) ? t(`kind.${c.kind}`) : c.kind}</span>
                <StatusBadge kind="switchboardChange" value={c.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                {c.requestedByName ?? "—"} · {format.dateTime(new Date(c.createdAt), "dateAndTime")}
              </p>
              {c.error && <p className="text-xs text-destructive">{c.error}</p>}
              {undoable.has(c.id) && (
                <Button variant="outline" size="sm" disabled={undoing === c.id} onClick={() => undo(c.id)}>
                  {t("historyUndo")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
