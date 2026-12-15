// Handoff corregir-cita-agendada (cmr-be #838): only the columns the user actually touched go in the
// PATCH body — never the whole form, and never a field whose edited value matches what the GET brought.

export interface EditBookingFieldValue {
  column: string;
  value: number | string | null;
}

/** `values` for PATCH .../booking: the touched columns whose value differs from the GET's. */
export function editBookingChanges(
  fields: readonly EditBookingFieldValue[],
  edited: Record<string, number | string | null>,
): Record<string, number | string | null> {
  const out: Record<string, number | string | null> = {};
  for (const f of fields) {
    if (!(f.column in edited)) continue;
    if (edited[f.column] !== f.value) out[f.column] = edited[f.column];
  }
  return out;
}
