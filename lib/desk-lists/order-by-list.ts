// The top bar's desk-list filter (handoff .personal/handoff-listas-del-dia-farmacia.md): filtering to
// a list must show patients IN THE ORDER THEY WERE ADDED to it (arrival order), never the board's own
// sort — a FIFO queue, not "whoever's filtered happens to sort first". `orderedIds` is the desk list's
// own patient order (the BE already returns it that way); this both filters AND reorders in one pass.
export function orderPatientsByDeskList<T extends { patientId: string }>(
  patients: readonly T[],
  orderedIds: readonly string[],
): T[] {
  const byId = new Map(patients.map((p) => [p.patientId, p]));
  const out: T[] = [];
  for (const id of orderedIds) {
    const p = byId.get(id);
    if (p) out.push(p);
  }
  return out;
}
