"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { HistoryIcon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { CallcenterNumberHistorySheet } from "./callcenter-number-history-sheet";

// Self-contained like CallcenterJourneyButton: owns its own Sheet open state. Reused on every row that
// links into a call's number history (cmr-be PR #1014).
export function CallcenterNumberHistoryButton({ callId }: { callId: string }) {
  const t = useTranslations("callcenter.numberStory");
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} title={t("open")}>
        <HugeiconsIcon icon={HistoryIcon} className="size-3.5" />
      </Button>
      <CallcenterNumberHistorySheet open={open} onOpenChange={setOpen} callId={callId} />
    </>
  );
}
