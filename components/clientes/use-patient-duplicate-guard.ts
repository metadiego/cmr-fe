"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { checkPatientDuplicates, listRelationTypes, type DuplicateCheck, type RelationType } from "@/lib/api/patient-duplicates";
import { getPaciente, type Paciente } from "@/lib/api/pacientes";
import { duplicateCheckInput, duplicateConflict, type DuplicateConflict } from "@/lib/pacientes/duplicate-guard";
import { ApiError } from "@/lib/api/types";
import { toastError } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";

/**
 * The patient form's duplicate guard (cmr-be #857). `live`: look-alikes while typing (debounced 500 ms,
 * keyed by tenant + the fields it reads so a stale answer never shows; never blocks). `conflict`: the step
 * the last save's 409 asked for, cleared as soon as a field the guard reads changes. `takeError` is the
 * form's onError hook; `loadExisting` fetches the patient picked with «Abrir / agendar».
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
        .catch(() => {}); // silent: the save re-checks and answers with a 409
    }, 500);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
    // `key` already carries tenant + input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, patientId]);

  const [conflictState, setConflictState] = React.useState<{ key: string; c: DuplicateConflict } | null>(null);
  const conflict = conflictState && conflictState.key === key ? conflictState.c : null;
  const { state: relTypes } = useResource<RelationType[]>(
    () => (conflict?.kind === "family" ? listRelationTypes() : Promise.resolve([])),
    [conflict?.kind],
  );

  return {
    live: liveRes && liveRes.key === key ? liveRes.res : null,
    conflict,
    relationTypes: relTypes.kind === "ok" ? relTypes.data : [],
    /** True when `err` is one of the guard's 409s (now shown as a step): the form keeps what was typed. */
    takeError(err: unknown): boolean {
      const c = err instanceof ApiError ? duplicateConflict(err) : null;
      if (!c) return false;
      setConflictState({ key, c });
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
      setConflictState(null);
    },
  };
}
