// One vial per patient (cmr-be #903/904, owner 15-dic-2026, docs/specs/one-vial-per-patient.md): a
// service configured this way gives each patient ONE vial for their whole treatment. Pure selection of
// which open vial is theirs, out of the product's open vials at a center (lib/api/inventario.ts's
// listVialesAbiertos) — distinct from lib/frontdesk/vial-remnant.ts, which is the OTHER feature
// (shared vials split across visits, sessionUnit 'vial'); the two never apply to the same service.

export interface PatientVialLike {
  patientId: string | null;
  status: "abierto" | "agotado" | "descartado";
  openedAt: string | null;
}

/** The patient's own vial: the most recently opened one that is still theirs — a discarded vial was
 *  replaced by a later "Abrir vial nuevo" and is never shown again. null = none opened yet. */
export function currentPatientVial<T extends PatientVialLike>(vials: readonly T[], patientId: string): T | null {
  const mine = vials.filter((v) => v.patientId === patientId && v.status !== "descartado");
  if (mine.length === 0) return null;
  return [...mine].sort((a, b) => (b.openedAt ?? "").localeCompare(a.openedAt ?? ""))[0];
}
