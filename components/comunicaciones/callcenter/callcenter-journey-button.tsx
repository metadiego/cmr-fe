"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { CallcenterJourneySheet } from "./callcenter-journey-sheet";

// Self-contained like CallcenterTranscriptButton: owns its own Sheet open state.
export function CallcenterJourneyButton({ journeyId, currentCallId, from, to }: { journeyId: string; currentCallId: string; from: string; to: string }) {
  const t = useTranslations("callcenter");
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} title={t("journeyOpen")}>
        <HugeiconsIcon icon={Clock01Icon} className="size-3.5" />
      </Button>
      <CallcenterJourneySheet open={open} onOpenChange={setOpen} journeyId={journeyId} currentCallId={currentCallId} from={from} to={to} />
    </>
  );
}
