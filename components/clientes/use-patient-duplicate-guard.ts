"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { checkPatientDuplicates, type DuplicateCheck, type DuplicateMatch } from "@/lib/api/patient-duplicates";
import { getPaciente, type Paciente } from "@/lib/api/pacientes";
import { duplicateCheckInput, savedDuplicateWarnings } from "@/lib/pacientes/duplicate-guard";
import { toastError } from "@/lib/api/errors";

/**
 * The patient form's duplicate guard (cmr-be #857). `live`: look-alikes while typing (debounced 500 ms,
 * keyed by tenant + the fields it reads so a stale answer never shows; never blocks). `saved`/`afterSave`:
 * the post-save notice when the save came back with duplicateWarnings (cmr-be #865/#866 — saving never
 * returns a duplicate 409 anymore). `loadExisting` fetches the patient picked with «Abrir / agendar».
 */
export function usePatientDuplicateGuard({
  open,
  tenant,
  patientId,
  payload,
}: {
  open: boolean;
  tenant?: string;
  patientId?: string;
  payload: Record<string, unknown>;
}) {
  const tRoot = useTranslations();
  const input = duplicateCheckInput(payload as Parameters<typeof duplicateCheckInput>[0]);
  const key = `${tenant ?? ""}|${JSON.stringify(input)}`;
  const [liveRes, setLiveRes] = React.useState<{ key: string; res: DuplicateCheck } | null>(null);
  React.useEffect(() => {
    if (!open || !input || !tenant) return;
    let cancel = false;
    const timer = setTimeout(() => {
      checkPatientDuplicates(input, tenant, patientId)
        .then((res) => !cancel && setLiveRes({ key, res }))
        .catch(() => {}); // silent: the save re-checks and answers with duplicateWarnings
    }, 500);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
    // `key` already carries tenant + input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, patientId]);

  // A save that went through with duplicateWarnings (cmr-be #865): the form shows the notice before closing.
  const [savedState, setSavedState] = React.useState<{ saved: Paciente; matches: DuplicateMatch[]; total: number } | null>(null);

  return {
    live: liveRes && liveRes.key === key ? liveRes.res : null,
    saved: savedState,
    /** True when the save came back with duplicateWarnings: keep the form open on the notice. */
    afterSave(saved: Paciente): boolean {
      const w = savedDuplicateWarnings(saved);
      if (!w) return false;
      setSavedState({ saved, ...w });
      return true;
    },
    async loadExisting(id: string): Promise<Paciente | null> {
      try {
        return await getPaciente(id, tenant);
      } catch (e) {
        toastError(e, tRoot);
        return null;
      }
    },
    reset() {
      setLiveRes(null);
      setSavedState(null);
    },
  };
}
