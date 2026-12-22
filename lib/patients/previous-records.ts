// cmr-be #947 (record taken at the destination → new number). Pure, tested.
import type { PreviousRecordRaw } from "../api/pacientes.ts";

export type PreviousRecord = { record: string; reason: string | null; at: string | null };

/** The chart's previous records, newest first as the BE sends them; rows without a number dropped. */
export function previousRecordsOf(p: { previousRecords?: readonly PreviousRecordRaw[] | null }): PreviousRecord[] {
  return (p.previousRecords ?? []).flatMap((r) => {
    const record = r.record ?? r.medicalRecordNumber ?? null;
    return record ? [{ record, reason: r.reason ?? null, at: r.at ?? null }] : [];
  });
}

/** What the transfer preview says when the destination already uses the patient's record: the number it
 *  arrives with and the original kept. null when nothing is held. */
export function recordHeldNotice(chart: {
  medicalRecordNumber?: string | null;
  record?: string | null;
  originalRecord?: string | null;
  recordHeld?: { count: number } | null;
}): { newRecord: string; originalRecord: string } | null {
  if (!chart.recordHeld || !(chart.recordHeld.count > 0)) return null;
  const newRecord = chart.medicalRecordNumber ?? chart.record ?? null;
  if (!newRecord) return null;
  return { newRecord, originalRecord: chart.originalRecord ?? "—" };
}
