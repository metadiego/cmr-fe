"use client";

import * as React from "react";

import { getRecordDueno, type RecordDueno } from "@/lib/api/pacientes";
import { ApiError } from "@/lib/api/types";

type Owner = NonNullable<RecordDueno["dueno"]>;

/**
 * Async duplicate check of a manually typed record number (moved out of paciente-form-sheet.tsx).
 * Debounced 400 ms, keyed by tenant+record so a stale response never labels the current value; the
 * "checking" spinner is DERIVED (no result yet for the key), never set synchronously in the effect.
 * No tenant yet (multi-center create): checking unscoped 400s / could accuse a duplicate from another
 * center, so nothing runs. The patient's own record on an edit (`ownRecord`) is never checked.
 */
export function useRecordOwnerCheck({
  open,
  tenant,
  record,
  ownId,
  ownRecord,
}: {
  open: boolean;
  tenant?: string;
  record: string;
  ownId?: string;
  /** The record the patient being edited already has; null on create. */
  ownRecord: string | null;
}) {
  const recordLimpio = record.trim();
  const recordKey = `${tenant ?? ""}|${recordLimpio}`;
  const needsCheck = open && !!recordLimpio && !!tenant && !(ownRecord != null && recordLimpio === ownRecord);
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

  // Owner surfaced by the live check (only when it matches the CURRENT value), or by the BE's 409 on save
  // (race fallback). Own record never counts.
  const checkVigente = recordCheck && recordCheck.key === recordKey ? recordCheck.res : null;
  const checkingRecord = needsCheck && (!recordCheck || recordCheck.key !== recordKey);
  // The 409 fallback owner is KEYED by tenant+record: switching centro or editing the number invalidates it.
  const [duenoServer, setDuenoServer] = React.useState<{ key: string; dueno: Owner } | null>(null);
  const duenoLive = checkVigente?.dueno && checkVigente.dueno.id !== ownId ? checkVigente.dueno : null;
  const dueno = duenoLive ?? (duenoServer?.key === recordKey ? duenoServer.dueno : null);

  return {
    recordLimpio,
    dueno,
    checkingRecord,
    recordDisponible: needsCheck && !!checkVigente && !dueno,
    /** Race fallback: someone took the record between the live check and the save — same big alert. */
    takeError(err: unknown): boolean {
      const owner = err instanceof ApiError && err.code === "PACIENTE_RECORD_DUPLICADO" ? (err.data?.dueno as Owner | undefined) : undefined;
      if (!owner || typeof owner !== "object" || !("firstName" in owner)) return false;
      setDuenoServer({ key: recordKey, dueno: owner });
      return true;
    },
    reset() {
      setRecordCheck(null);
      setDuenoServer(null);
    },
  };
}
