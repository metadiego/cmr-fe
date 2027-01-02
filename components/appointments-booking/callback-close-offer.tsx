"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { CallbackRequestDoneDialog } from "@/components/appointments-day/callback-request-done-dialog";

/** Offered after booking the caller of a callback request: closes it, with «Cita dada» already in the note. */
export function CallbackCloseOffer({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTranslations("callbackRequests.done");
  return (
    <CallbackRequestDoneDialog
      item={{ id }}
      initialNote={t("bookedNote")}
      onClose={onClose}
      onChanged={() => {}}
    />
  );
}
