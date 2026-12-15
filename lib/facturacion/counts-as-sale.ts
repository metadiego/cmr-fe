// Handoff facturación-totales-solo-emitidas, owner 04-dic-2026: a draft or voided invoice is not a
// sale. Every client-side count/sum over invoice rows (the list's totals bar, any CSV/report built
// from raw rows) must go through this instead of re-stating the condition per screen.
const NOT_A_SALE = new Set(["borrador", "anulada"]);

export function countsAsSale(estado: string | null | undefined): boolean {
  return !NOT_A_SALE.has(estado ?? "");
}
