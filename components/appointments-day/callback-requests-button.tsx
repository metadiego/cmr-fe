"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { UserCheckIcon } from "@hugeicons/core-free-icons";

import { listCallbackRequests } from "@/lib/api/callback-requests";
import { ApiError } from "@/lib/api/types";
import type { Centro } from "@/lib/api/centers";
import { pendingBadgeText } from "@/lib/comunicaciones/callback-requests";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CallbackRequestsSheet } from "./callback-requests-sheet";

// Shown for anyone allowed to read the list, whatever day the screen is on; the count is the number
// still pending. A 403 hides it entirely (handoff: no permission, no button).
export function CallbackRequestsButton({
  today,
  centers,
  open,
  onOpenChange,
}: {
  today: string;
  centers: readonly Centro[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const t = useTranslations("callbackRequests");
  const { state, refresh } = useResource(() => listCallbackRequests("pending", { limit: 1 }), []);

  if (state.kind === "fail" && state.error instanceof ApiError && state.error.status === 403) return null;

  const count = state.kind === "ok" ? state.data.pagination.total : 0;
  const badge = pendingBadgeText(count);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => onOpenChange(true)}>
        <HugeiconsIcon icon={UserCheckIcon} className="size-3.5" />
        {t("button")}
        {badge && <Badge variant="secondary" className="tabular-nums">{badge}</Badge>}
      </Button>
      <CallbackRequestsSheet
        open={open}
        onOpenChange={(v) => {
          onOpenChange(v);
          if (!v) refresh();
        }}
        today={today}
        centers={centers}
      />
    </>
  );
}
