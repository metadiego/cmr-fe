// A patient whose record belongs to another center but who has an appointment here (cmr-be,
// paciente-visitante-alerta-handoff-fe.md): shown with a warning, never blocked. Pure, tested.

type VisitorSource = { visitor?: boolean | null; clinicName?: string | null; medicalRecordNumber?: string | null };

/** The notice's values when the patient is a visitor, else null. Missing parts read as «—». */
export function visitorNotice(p: VisitorSource | null | undefined): { clinicName: string; record: string } | null {
  if (!p || p.visitor !== true) return null;
  return { clinicName: p.clinicName?.trim() || "—", record: p.medicalRecordNumber?.trim() || "—" };
}
