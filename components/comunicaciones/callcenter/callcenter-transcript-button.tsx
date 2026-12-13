"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { BotMessageSquareIcon } from "@hugeicons/core-free-icons";

import type { Call } from "@/lib/api/callcenter";
import { Button } from "@/components/ui/button";
import { CallcenterTranscriptSheet } from "./callcenter-transcript-sheet";

// Self-contained like CallcenterRecordingButton/CallcenterCallbackButton: owns its own Sheet open
// state, so either screen just drops it in next to "Escuchar" with no state lifted to the caller.
export function CallcenterTranscriptButton({ call, compact }: { call: Call; compact?: boolean }) {
  const t = useTranslations("callcenter");
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} title={t("transcriptOpen")}>
        <HugeiconsIcon icon={BotMessageSquareIcon} className="size-3.5" />
        {!compact && t("transcriptOpen")}
      </Button>
      <CallcenterTranscriptSheet open={open} onOpenChange={setOpen} callId={call.id} staffName={call.staffName} patientName={call.patientName} />
    </>
  );
}
