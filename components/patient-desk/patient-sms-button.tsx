"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Message01Icon } from "@hugeicons/core-free-icons";

import { listSmsMessages } from "@/lib/api/callcenter-sms";
import { apiErrorLabel } from "@/lib/api/errors";
import { ApiError } from "@/lib/api/types";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ErrorState, LoadingPanel } from "@/components/kit/panel";
import { SmsThreadList } from "@/components/comunicaciones/callcenter/sms-thread-list";

/** «SMS» in a patient's header: the count of texts with the patient; the thread opens on click. No
 *  permission (403) hides the button entirely. */
export function PatientSmsButton({ patientId, centerId }: { patientId: string; centerId?: string }) {
  const t = useTranslations("callcenter.sms");
  const tRoot = useTranslations();
  const [open, setOpen] = React.useState(false);
  const { state } = useResource(
    () => listSmsMessages({ patientId, limit: 100 }, centerId ? [centerId] : []),
    [patientId, centerId],
  );

  if (state.kind === "fail" && state.error instanceof ApiError && state.error.status === 403) return null;
  const count = state.kind === "ok" ? (state.data.pagination?.total ?? state.data.items.length) : null;

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <HugeiconsIcon icon={Message01Icon} className="size-3.5" />
        {t("button")}
        {count !== null && <span className="tabular-nums text-muted-foreground">{count}</span>}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[40vw]">
          <SheetHeader className="shrink-0 border-b px-6 py-4">
            <SheetTitle>{t("patientTitle")}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {state.kind === "loading" && <LoadingPanel rows={3} />}
            {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
            {state.kind === "ok" && <SmsThreadList messages={state.data.items} />}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
