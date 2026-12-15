// The patient's file doctor on a NEW appointment (owner rule, 11-nov-2026, relayed by cmr-be on
// 5-dic-2026): an inactive doctor (or the «Sin Medico» placeholder, legacy 000) counts as NO doctor and is
// never carried into a new record. The file doctor is preselected only when it is among the doctor
// options (active ones, another center's included under «otros»). When it is not, the field stays empty
// and the desk is told whose it was, so the empty select is never unexplained. Pure: file-doctor.test.ts.

export interface FileDoctorPatient {
  doctorId?: string | null;
  /** v2 GET /patients and /patients/:id (v1 `medicoNombre`), verified in prod on 5-dic-2026. */
  doctorName?: string | null;
}

export function fileDoctorChoice(
  patient: FileDoctorPatient | null | undefined,
  optionIds: readonly string[],
): { preselect: string; notListed: string | null } {
  const id = patient?.doctorId ?? "";
  if (!id) return { preselect: "", notListed: null };
  if (optionIds.includes(id)) return { preselect: id, notListed: null };
  return { preselect: "", notListed: patient?.doctorName?.trim() || null };
}
