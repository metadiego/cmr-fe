"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { CallOutgoing02Icon } from "@hugeicons/core-free-icons";

import { getCallcenterCommand, postCallcenterCallback, type MissedRecoveryItem } from "@/lib/api/callcenter";
import { formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { apiErrorLabel } from "@/lib/api/errors";
import { useConfirm } from "@/components/kit/confirm-host";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

const POLL_MS = 2000;
const TIMEOUT_MS = 60_000;

// Handoff "por recuperar" §Devolver: a lighter sibling of CallcenterCallbackButton — a recovery row
// carries no `pbx`/`extension` of its own (only `callbackCallId`), so there is no extension to choose
// between; it only re-dials the BE's own default extension for that call. An outward, irreversible
// action (rule 8): confirm first, never fire on bare Enter.
//
// Takes only the two fields it actually reads (cmr-be #900, handoff-callcenter-perdidas-asignadas.md):
// "Perdidas asignadas" rows are a `MissedAssignedItem`, not a `MissedRecoveryItem` — they share
// `number`/`callbackCallId` but not every field, so a `Pick` lets both screens reuse this one button
// without a fake adapter object.
export function CallcenterRecoveryCallbackButton({
  item,
  onDone,
}: {
  item: Pick<MissedRecoveryItem, "number" | "callbackCallId">;
  onDone: () => void;
}) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const [busy, setBusy] = React.useState(false);

  if (!item.callbackCallId) {
    return (
      <Tooltip content={t("recovery.dialByHand")}>
        <span>
          <Button variant="outline" size="sm" disabled>
            <HugeiconsIcon icon={CallOutgoing02Icon} className="size-3.5" />
            {t("callback")}
          </Button>
        </span>
      </Tooltip>
    );
  }

  async function fire() {
    const ok = await confirm({
      title: t("callbackConfirmTitle"),
      description: t("recovery.callbackConfirmBody", { number: formatLineNumber(item.number) }),
      confirmLabel: t("callbackConfirm"),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await postCallcenterCallback(item.callbackCallId!);
      const toastId = toast(t("callbackDialing", { number: r.number, extension: r.extension }));
      const startedAt = Date.now();
      for (;;) {
        await new Promise((res) => setTimeout(res, POLL_MS));
        const cmd = await getCallcenterCommand(r.id);
        if (cmd.status === "done") {
          toast.success(t("callbackDone"), { id: toastId });
          onDone();
          return;
        }
        if (cmd.status === "failed") {
          toast.error(cmd.error || t("callbackFailed"), { id: toastId });
          return;
        }
        if (Date.now() - startedAt > TIMEOUT_MS) {
          toast.error(t("callbackTimeout"), { id: toastId });
          return;
        }
      }
    } catch (err) {
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" size="sm" disabled={busy} onClick={fire}>
      <HugeiconsIcon icon={CallOutgoing02Icon} className="size-3.5" />
      {t("callback")}
    </Button>
  );
}
