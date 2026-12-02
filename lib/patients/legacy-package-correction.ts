// Pure form logic for "Corregir" on a legacy package (handoff
// correccion-paquetes-del-legado, cmr-be PR #740, 28-nov-2026; back on the patient RECORD and with
// «Transferidas», cmr-be #807, owner 2-dec-2026 — docs/specs/corregir-paquetes-del-legado-desde-la-ficha.md). Kept separate from the dialog
// component so the arithmetic — what's missing, what's invalid, what the shortcut does, what the
// PATCH actually sends — is testable without mounting anything (rule 5).
export type LegacyPackageCorrectionForm = {
  totalSessions: string
  deliveredSessions: string
  transferredSessions: string
  motivo: string
}

export type LegacyPackageCorrectionField =
  | "total"
  | "delivered"
  | "transferred"
  | "reason"

export function legacyPackageCorrectionMissing(
  f: LegacyPackageCorrectionForm
): LegacyPackageCorrectionField[] {
  const missing: LegacyPackageCorrectionField[] = []
  if (f.totalSessions.trim() === "") missing.push("total")
  if (f.deliveredSessions.trim() === "") missing.push("delivered")
  if (f.transferredSessions.trim() === "") missing.push("transferred")
  if (f.motivo.trim() === "") missing.push("reason")
  return missing
}

export type LegacyPackageCorrectionInvalid =
  | "notInteger"
  | "negative"
  | "deliveredOverTotal"

// Filled but not a valid correction. Never "missing" (rule 8): a reason, shown without disabling the
// fields themselves. Only checked once both numbers are present — `legacyPackageCorrectionMissing`
// already covers the empty case.
export function legacyPackageCorrectionInvalid(
  f: LegacyPackageCorrectionForm
): LegacyPackageCorrectionInvalid | null {
  if (
    f.totalSessions.trim() === "" ||
    f.deliveredSessions.trim() === "" ||
    f.transferredSessions.trim() === ""
  )
    return null
  const total = Number(f.totalSessions)
  const delivered = Number(f.deliveredSessions)
  const transferred = Number(f.transferredSessions)
  if (![total, delivered, transferred].every(Number.isInteger))
    return "notInteger"
  if (total < 0 || delivered < 0 || transferred < 0) return "negative"
  if (delivered > total) return "deliveredOverTotal"
  return null
}

// "Cerrar este paquete": total := delivered + transferred + refunded — a vitamina C package bought as
// one dose, corrected to say exactly what was given, nothing left pending. A number not yet typed counts 0.
export function closePackageForm(
  f: LegacyPackageCorrectionForm,
  refundedSessions = 0
): LegacyPackageCorrectionForm {
  const n = (v: string) =>
    Number.isInteger(Number(v)) && v.trim() !== "" ? Number(v) : 0
  return {
    ...f,
    totalSessions: String(
      n(f.deliveredSessions) +
        n(f.transferredSessions) +
        Math.max(0, refundedSessions)
    ),
  }
}

export type LegacyPackageCorrectionPayload = {
  totalSessions?: number
  deliveredSessions?: number
  transferredSessions?: number
  motivo: string
}

// The PATCH only names the field(s) that actually moved from the package's current numbers.
export function legacyPackageCorrectionPayload(
  f: LegacyPackageCorrectionForm,
  current: {
    totalSessions: number
    deliveredSessions: number
    transferredSessions: number
  }
): LegacyPackageCorrectionPayload {
  const total = Number(f.totalSessions)
  const delivered = Number(f.deliveredSessions)
  const transferred = Number(f.transferredSessions)
  const payload: LegacyPackageCorrectionPayload = { motivo: f.motivo.trim() }
  if (total !== current.totalSessions) payload.totalSessions = total
  if (delivered !== current.deliveredSessions)
    payload.deliveredSessions = delivered
  if (transferred !== current.transferredSessions)
    payload.transferredSessions = transferred
  return payload
}

/** What would stay pending with the numbers typed (refunds as the package has them); null while a number
 *  is not a valid integer. Shown live so the person sees the result before saving. */
export function pendingPreview(
  f: LegacyPackageCorrectionForm,
  refundedSessions: number
): number | null {
  const n = [f.totalSessions, f.deliveredSessions, f.transferredSessions].map(
    (v) => (v.trim() === "" ? NaN : Number(v))
  )
  if (!n.every(Number.isInteger)) return null
  return Math.max(0, n[0] - n[1] - n[2] - Math.max(0, refundedSessions || 0))
}
