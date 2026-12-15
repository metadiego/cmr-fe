// Mirrors the BE's own rule (cmr-be src/modules/facturacion/courtesy/courtesy-reason-required.ts,
// #868, docs/specs/motivo-de-cortesia.md): a priced line given away at 100% (line, group or global
// discount all land here, since `total` is the line's FINAL amount) needs a reason before issuing.
// FE-only duplicate for the proactive selector; the BE is still the authority — a 400
// COURTESY_REASON_REQUIRED on emit is handled regardless of what this said.

export interface CourtesyLine {
  unitPrice: number;
  quantity: number;
  total: number;
}

export function givenAtFullDiscount(line: CourtesyLine): boolean {
  return line.unitPrice * line.quantity > 0 && line.total <= 0;
}

export function courtesyReasonRequired(lines: readonly CourtesyLine[], courtesyReasonId: string | null | undefined): boolean {
  return !courtesyReasonId && lines.some(givenAtFullDiscount);
}
