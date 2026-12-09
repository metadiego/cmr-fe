"use client";

import * as React from "react";

import { checkDuplicates, type DuplicateCheckResult } from "@/lib/api/patient-duplicates";
import type { FormState } from "@/components/clientes/paciente-form-model";
import { getActiveCentro, isClinicViewAll } from "@/lib/tenant";
import {
  acknowledgeAll,
  duplicateConflict,
  guardBlock,
  guardIdentity,
  liveCheckRequest,
  mergeAnswers,
  type DuplicateConflict,
  type GuardAnswers,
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

const NO_ANSWERS: GuardAnswers = { acknowledged: [], links: [] };

/**
 * The three 409 steps: the conflict on screen and the answers the person gave. Acknowledgements
 * accumulate across retries (the BE keeps honouring them). The shown 409 and the chosen family links
 * belong to the name and phones they were answered for: changing either hides the panel and drops the
 * links (the BE adds every link it is sent, so a link chosen for another name must not ride along).
 */
export function useGuardSteps(form: FormState) {
  const identity = guardIdentity(form);
  const [shown, setShown] = React.useState<{ identity: string; conflict: DuplicateConflict } | null>(null);
  const [acknowledged, setAcknowledged] = React.useState<string[]>([]);
  const [links, setLinks] = React.useState<{ identity: string; links: GuardAnswers["links"] }>({
    identity: "",
    links: [],
  });

  const conflict = shown?.identity === identity ? shown.conflict : null;
  const answers: GuardAnswers = {
    acknowledged,
    links: links.identity === identity ? links.links : [],
  };

  return {
    conflict,
    answers,
    block: guardBlock(conflict, answers.links),
    /** onError of the save: true when the error was one of the guard's 409s (now on screen). */
    onError(err: unknown): boolean {
      const c = duplicateConflict(err);
      if (!c) return false;
      setShown({ identity, conflict: c });
      return true;
    },
    link(relatedPatientId: string, relationTypeId: string) {
      const next = mergeAnswers(answers, { acknowledged: [], links: [{ relatedPatientId, relationTypeId }] });
      setLinks({ identity, links: next.links });
    },
    /** «Es otra persona»: confirms every shown match; returns the answers to send right away. */
    acknowledgeShown(): GuardAnswers {
      const next = mergeAnswers(answers, acknowledgeAll(conflict?.matches ?? []));
      setAcknowledged(next.acknowledged);
      return next;
    },
    reset() {
      setShown(null);
      setAcknowledged(NO_ANSWERS.acknowledged);
      setLinks({ identity: "", links: [] });
    },
  };
}
