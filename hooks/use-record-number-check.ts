"use client";

import * as React from "react";

import { getRecordDueno, type RecordDueno } from "@/lib/api/pacientes";

type Owner = NonNullable<RecordDueno["dueno"]>;

/**
 * Async duplicate check of the manual record number of the patient form (moved out of
 * components/clientes/paciente-form-sheet.tsx unchanged). Debounced 400 ms, keyed by tenant+record so a
 * stale response never labels the current value; "checking" is DERIVED (no result yet for the key),
 * never set synchronously in the effect.
 */
export function useRecordNumberCheck(o: {
  open: boolean;
  record: string;
  tenant: string | undefined;
  isEdit: boolean;
  /** The edited patient: its own record and id never count as a duplicate. */
  own?: { id: string; medicalRecordNumber?: string | null };
}) {
  const { open, tenant, isEdit, own } = o;
  const recordLimpio = o.record.trim();
  const recordKey = `${tenant ?? ""}|${recordLimpio}`;
  // No tenant yet (multi-center create): checking unscoped 400s / could accuse a duplicate from another
  // center. recordKey includes the tenant (re-checks on centro change). Own record on edit: nothing to check.
  const needsCheck =
    open && !!recordLimpio && !!tenant && !(isEdit && recordLimpio === (own?.medicalRecordNumber ?? ""));
  // res null = the check failed (silent: the BE re-validates on save with 409).
  const [recordCheck, setRecordCheck] = React.useState<{ key: string; res: RecordDueno | null } | null>(null);
  React.useEffect(() => {
    if (!needsCheck) return;
    let cancel = false;
    const timer = setTimeout(() => {
      getRecordDueno(recordLimpio, tenant)
        .then((res) => {
          if (!cancel) setRecordCheck({ key: recordKey, res });
        })
        .catch(() => {
          if (!cancel) setRecordCheck({ key: recordKey, res: null });
        });
    }, 400);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [needsCheck, recordKey, recordLimpio, tenant]);

  // Owner surfaced by the live check (only when it matches the CURRENT value),
  // or by the BE's 409 on save (race fallback). Own record never counts.
  const checkVigente = recordCheck && recordCheck.key === recordKey ? recordCheck.res : null;
  const checkingRecord = needsCheck && (!recordCheck || recordCheck.key !== recordKey);
  // The 409 fallback owner is KEYED by tenant+record: switching centro or editing the number invalidates it.
  const [duenoServer, setDuenoServer] = React.useState<{ key: string; dueno: Owner } | null>(null);
  const duenoLive = checkVigente?.dueno && checkVigente.dueno.id !== own?.id ? checkVigente.dueno : null;
  const dueno = duenoLive ?? (duenoServer?.key === recordKey ? duenoServer.dueno : null);
  const recordDisponible = needsCheck && !!checkVigente && !dueno;

  return {
    recordLimpio,
    dueno,
    checkingRecord,
    recordDisponible,
    /** Race fallback: the save's 409 named the owner of the current record. */
    flagOwner: (owner: Owner) => setDuenoServer({ key: recordKey, dueno: owner }),
    reset: () => {
      setRecordCheck(null);
      setDuenoServer(null);
    },
  };
}
