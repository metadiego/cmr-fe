// Is an invoice a CONSULTATION one (consultation cash box and catalogue)? The BE's `context` field is what
// actually classifies it; older payloads without it fall back to "has an appointment". An additional
// consultation invoice (cmr-be #862, isAdditional) carries both, so it gets the consultation catalogue too.
export function isConsultationInvoice(f: { context?: string | null; appointmentId?: string | null }): boolean {
  if (f.context === "consulta" || f.context === "general") return f.context === "consulta";
  return !!f.appointmentId;
}
