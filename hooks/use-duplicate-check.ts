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
  guardView,
  liveCheckRequest,
  type GuardAction,
  type GuardAnswers,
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
  needsLink: "blockNeedsLink",
  possible: "blockPossible",
  none: null,
} as const;

/**
 * The three 409 steps: the conflict on screen and the answers the person gave. Every transition is
 * `guardReducer` (lib/patients/duplicate-guard.ts). The state is re-initialised on every open and on
 * another patient by `useDialogForm`, the same way the form itself is, so answers given for one
 * patient can never ride on the next one's save, however the host closes or swaps the sheet.
 */
export function useGuardSteps(form: FormState, open: boolean, recordKey: unknown, tenant: string | undefined, isEdit: boolean) {
  // The center is part of it: switching center in a multi-center create hides the step and its links.
  const identity = guardIdentity(form, tenant);
  const [state, setState] = useDialogForm<GuardState>(() => GUARD_EMPTY, open, recordKey);
  const { conflict, answers } = guardView(state, identity);
  const dispatch = (a: GuardAction) => setState((s) => guardReducer(s, a));
  const block = guardBlock(conflict, answers.links);

  return {
    conflict,
    answers,
    block,
    /** The `patients.duplicate.*` key of the reason shown with `block` (blocked always comes with one). */
    // On an edit there is no «Usar este paciente»: the reason only says to change the name.
    reasonKey: BLOCK_REASON[block === "refused" && isEdit ? "refusedEdit" : (block ?? "none")],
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
    /** «Es otra persona»: confirms every shown match; returns the answers to send right away. */
    acknowledgeShown(): GuardAnswers {
      const next = guardReducer(state, { type: "acknowledgeShown", identity });
      setState(() => next);
      return guardView(next, identity).answers;
    },
    reset: () => dispatch({ type: "reset" }),
  };
}
