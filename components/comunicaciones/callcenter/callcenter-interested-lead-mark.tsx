"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { UserCheckIcon } from "@hugeicons/core-free-icons";

import type { MissedAssignedInterestedLead } from "@/lib/api/callcenter-missed-assigned";
import { Tooltip } from "@/components/ui/tooltip";
import { CallcenterTranscriptSheet } from "./callcenter-transcript-sheet";

export function CallcenterInterestedLeadMark({ lead }: { lead: MissedAssignedInterestedLead }) {
  const t = useTranslations("callcenter.missed");
  const [open, setOpen] = React.useState(false);
  const label = t("interested_lead");
  const tip = lead.explanation ?? t("interested_lead_topics", { topics: lead.topics.join(", ") });

  return (
    <>
      <Tooltip content={tip}>
        <button
          type="button"
          aria-label={label}
          onClick={() => setOpen(true)}
          className="mr-1 inline-flex align-middle text-primary"
        >
          <HugeiconsIcon icon={UserCheckIcon} className="size-4" />
        </button>
      </Tooltip>
      <CallcenterTranscriptSheet open={open} onOpenChange={setOpen} callId={lead.callId} staffName={null} patientName={null} />
    </>
  );
}
