"use client";

import * as React from "react";

import { checkDuplicates, type DuplicateCheckResult } from "@/lib/api/patient-duplicates";
import type { FormState } from "@/components/clientes/paciente-form-model";
import { getActiveCentro, isClinicViewAll } from "@/lib/tenant";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import {
  GUARD_EMPTY,
  duplicateConflict,
  guardBlock,
  guardIdentity,
  guardReducer,
  guardPayload,
  guardView,
  liveCheckRequest,
  shownMatches,
  splitByCenter,
  saveBlock,
  type GuardAction,
  type MatchChoice,
  type GuardState,
} from "@/lib/patients/duplicate-guard";

// The patient duplicate guard of the shared patient form (docs/specs/patient-duplicate-guard-handoff-fe.md).
// Every decision is in lib/patients/duplicate-guard.ts; these hooks only hold state.

/**
 * Live check while typing: debounced 400 ms and keyed by `duplicateCheckKey`, so a stale answer never
 * labels the current input (same pattern as the record-number check). Failures are silent: the BE
 * re-checks on save. `checking` is derived, never set inside the effect.
 */
export function useDuplicateCheck(o: {
  open: boolean;
  form: FormState;
  /** The stored patient on an edit: unchanged guarded fields → no check. */
  initial?: FormState;
  patientId?: string;
  tenant: string | undefined;
}) {
  // No active center (or the top bar on «Ambos»): the request names the form's center itself.
  const sessionHasCenter = !!getActiveCentro() && !isClinicViewAll();
  const req = o.open
    ? liveCheckRequest({ form: o.form, initial: o.initial, patientId: o.patientId, tenant: o.tenant, sessionHasCenter })
    : null;
  const key = req?.key ?? null;
  const body = req ? JSON.stringify(req.input) : null;
  const tenant = o.tenant;

  const [last, setLast] = React.useState<{ key: string; res: DuplicateCheckResult | null } | null>(null);
  React.useEffect(() => {
    if (!key || !body) return;
    let cancel = false;
    const timer = setTimeout(() => {
      checkDuplicates(JSON.parse(body), tenant)
        .then((res) => {
          if (!cancel) setLast({ key, res });
        })
        .catch(() => {
          if (!cancel) setLast({ key, res: null });
        });
    }, 400);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [key, body, tenant]);

  const current = key && last?.key === key ? last.res : null;
  return {
    /** The answer for the CURRENT input only (null while checking, on failure, or with nothing to check). */
    result: current && current.matches.length ? current : null,
    checking: !!key && last?.key !== key,
    reset: () => setLast(null),
  };
}

const BLOCK_REASON = {
  refused: "blockRefused",
  refusedEdit: "blockRefusedEdit",
  needsChoice: "blockNeedsChoice",
  needsLink: "blockNeedsLink",
  needsReason: "blockNeedsReason",
  elsewhere: "blockElsewhere",
  none: null,
} as const;

/**
 * The guard's matches and answers. Every match blocks the save (owner, 9-dec-2026 evening), so the
 * panel acts on the live check as soon as it answers; a save's 409 (a race, or more than 10 matches)
 * takes its place for the same input. Every transition is `guardReducer` (lib/patients/duplicate-guard.ts).
 * The state is re-initialised on every open and on another patient by `useDialogForm`, the same way the
 * form itself is, so answers given for one patient can never ride on the next one's save.
 */
export function useGuardSteps(
  form: FormState,
  open: boolean,
  recordKey: unknown,
  tenant: string | undefined,
  isEdit: boolean,
  live: DuplicateCheckResult | null,
) {
  // The center is part of it: switching center in a multi-center create hides the step and its links.
  const identity = guardIdentity(form, tenant);
  const [state, setState] = useDialogForm<GuardState>(() => GUARD_EMPTY, open, recordKey);
  const { conflict, answers } = guardView(state, identity);
  const dispatch = (a: GuardAction) => setState((s) => guardReducer(s, a));
  // The same person in another center leaves the guard as `elsewhere` and blocks: bring it (cmr-be #950);
  // on an edit it only blocks when the BE says so (`allowsEdit`).
  const { local: shown, elsewhere } = splitByCenter(shownMatches(conflict, live));
  const block = saveBlock(guardBlock(shown?.matches ?? [], answers), elsewhere);

  return {
    /** The matches on screen (409 or live) of THIS center, or null. */
    shown,
    /** The same person in another center: an amber notice, with «Traer de …» on a create. */
    elsewhere,
    answers,
    block,
    /** The `patients.duplicate.*` key of the reason shown with `block` (blocked always comes with one). */
    // On an edit there is no «Usar este paciente» nor «Traer de …»: the reason only says to change the data.
    reasonKey: BLOCK_REASON[isEdit && (block === "refused" || block === "elsewhere") ? "refusedEdit" : (block ?? "none")],
    /** The guard fields of the save body. */
    payload: () => guardPayload(answers, shown?.matches ?? []),
    /** onError of the save: true when the error was one of the guard's 409s (now on screen). */
    onError(err: unknown): boolean {
      const c = duplicateConflict(err);
      if (!c) return false;
      dispatch({ type: "conflict", conflict: c, identity });
      return true;
    },
    link: (relatedPatientId: string, relationTypeId: string) =>
      dispatch({ type: "link", relatedPatientId, relationTypeId, identity }),
    unlink: (relatedPatientId: string) => dispatch({ type: "unlink", relatedPatientId, identity }),
    setReason: (relatedPatientId: string, reason: string) => dispatch({ type: "reason", relatedPatientId, reason }),
    /** Step 1 of a match: who the new patient is (same / family / other). */
    choose: (relatedPatientId: string, choice: MatchChoice) => dispatch({ type: "choose", relatedPatientId, choice }),
    reset: () => dispatch({ type: "reset" }),
  };
}
