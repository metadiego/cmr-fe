"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { getDoNotCall, postDoNotCallRemove, type DoNotCallEntry } from "@/lib/api/callcenter-missed-assigned";
import { formatCallTimestamp, formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { apiErrorLabel } from "@/lib/api/errors";
import { ApiError } from "@/lib/api/types";
import { useResource } from "@/hooks/use-resource";
import { useConfirm } from "@/components/kit/confirm-host";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

// cmr-be #979, handoff-perdidas-no-interesado.md §3: manager-only list of numbers a "No interesado"
// close put off limits. `callcenter.missed.assign` only — the caller (CallcenterMissedAssignedButton)
// already gates this behind that same permission (it's a third tab next to Supervisión/Lista), but a
// 403 is still handled gracefully here too, same defensive pattern as the distribution panel.
export function CallcenterDoNotCallPanel() {
  const t = useTranslations("callcenter.doNotCall");
  const tRoot = useTranslations();
  const locale = useLocale() === "en" ? "en" : "es";
  const confirm = useConfirm();
  const [includeRemoved, setIncludeRemoved] = React.useState(false);
  const { state, reload } = useResource(() => getDoNotCall(includeRemoved), [includeRemoved]);

  async function remove(entry: DoNotCallEntry) {
    const ok = await confirm({
      title: t("removeConfirmTitle", { number: formatLineNumber(entry.number) }),
      description: t("removeConfirmBody"),
    });
    if (!ok) return;
    try {
      await postDoNotCallRemove(entry.id);
      toast.success(t("removed"));
    } catch (err) {
      // 409 DO_NOT_CALL_ALREADY_REMOVED: someone else already took it off — reload either way so the
      // row reflects reality instead of staying stuck on a stale "Quitar" button.
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      reload();
    }
  }

  if (state.kind === "fail" && state.error instanceof ApiError && state.error.status === 403) return null;

  return (
    <Panel
      title={t("title")}
      actions={
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={includeRemoved} onCheckedChange={setIncludeRemoved} aria-label={t("includeRemoved")} />
          {t("includeRemoved")}
        </label>
      }
    >
      {state.kind === "loading" && <LoadingPanel rows={4} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
      {state.kind === "ok" &&
        (state.data.items.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colNumber")}</Th>
                <Th>{t("colNote")}</Th>
                <Th>{t("colMarkedBy")}</Th>
                <Th>{t("colMarkedAt")}</Th>
                <Th>{t("colExpiresAt")}</Th>
                <Th>{t("colActive")}</Th>
                <Th right>{""}</Th>
              </>
            }
          >
            {state.data.items.map((item) => (
              <tr key={item.id}>
                <Td>{formatLineNumber(item.number)}</Td>
                <Td className="max-w-xs truncate text-muted-foreground">{item.note ?? "—"}</Td>
                <Td>{item.markedByName ?? "—"}</Td>
                <Td>{formatCallTimestamp(item.markedAt, locale)}</Td>
                <Td>{item.expiresAt ? formatCallTimestamp(item.expiresAt, locale) : t("never")}</Td>
                <Td>
                  <Badge variant={item.active ? "destructive" : "secondary"}>
                    {item.active ? tRoot("common.yes") : tRoot("common.no")}
                  </Badge>
                </Td>
                <Td className="text-right">
                  {item.active && (
                    <Button variant="outline" size="sm" onClick={() => remove(item)}>
                      {t("remove")}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </RecordTable>
        ))}
    </Panel>
  );
}
