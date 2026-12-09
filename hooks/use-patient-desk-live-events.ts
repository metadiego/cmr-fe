"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { CitaStreamEvent } from "@/lib/api/citas-stream";
import type { useSelfCheckInToday } from "@/hooks/use-self-check-in-today";
import type { useDeskListsToday } from "@/hooks/use-desk-lists-today";

// patient-desk's two SSE side effects, pulled out of the component (which was about to clear its
// 600-line ceiling) since both are pure wiring with no JSX of their own.
//
// onAutoregistro (cmr-be #802): a patient checked themselves in via the QR — a yellow toast (not the
// normal success/info colors, so staff can tell it apart from someone the desk marked present), then
// re-pull today's count/icons. The board's own refetch (onInvalidate) already fires separately.
//
// onDeskList (cmr-be #804): a desk list changed (another tab, another person) — just refetch, no
// toast (the handoff only asks for a refresh here).
export function usePatientDeskLiveEvents(
  selfCheckInToday: ReturnType<typeof useSelfCheckInToday>,
  deskLists: ReturnType<typeof useDeskListsToday>,
): { onAutoregistro: (e: CitaStreamEvent) => void; onDeskList: (e: CitaStreamEvent) => void } {
  const tRoot = useTranslations();
  const onAutoregistro = React.useCallback(
    (e: CitaStreamEvent) => {
      // `status` carries a different shape for this entity (name/marked/at/source) than the cita
      // one the type declares — the stream's key-translation layer is uniform across entities.
      const name = (e.status as unknown as { name?: string } | undefined)?.name;
      if (name) toast(tRoot("selfCheckIn.arrivedToast", { name }), { className: "bg-warning! text-warning-foreground! border-warning!" });
      selfCheckInToday.refresh();
    },
    [tRoot, selfCheckInToday],
  );
  const onDeskList = React.useCallback(() => deskLists.refresh(), [deskLists]);
  return { onAutoregistro, onDeskList };
}
