// «Desactivar» on the patient record asks why (cmr-be #905, docs/specs/paciente-fallecido-handoff-fe.md).
// «Fallecido» does NOT deactivate: DELETE ?reason=deceased marks deceased=true and keeps the record
// visible; «Otro motivo» is the plain deactivation (active=false).

export type DeactivateReason = "deceased" | "other"

/** The DELETE path for the chosen reason. */
export function deactivatePath(patientId: string, reason: DeactivateReason): string {
  const base = `/patients/${encodeURIComponent(patientId)}`
  return reason === "deceased" ? `${base}?reason=deceased` : base
}

/** After confirming: a deceased patient stays on the record (to show the badge); otherwise back to the list. */
export function leavesRecord(reason: DeactivateReason): boolean {
  return reason !== "deceased"
}
