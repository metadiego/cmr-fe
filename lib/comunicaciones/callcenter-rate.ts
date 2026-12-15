// Pure helpers for rendering a breakdown card's answer rate (cmr-be #891,
// handoff-callcenter-rango-de-fechas-y-metricas.md §2): `answerRate` is `null` below
// `minCallsForRate` calls — never render 0%/100% off a sparse sample, and a channel with no calls
// at all in range is a different case again (dimmed/hidden, not "0%").

export type CardBreakdown = { total: number; answerRate: number | null };

/** A card with nothing at all in range (e.g. a marketing channel that got zero calls this week). */
export function isZeroCard(b: CardBreakdown): boolean {
  return b.total === 0;
}

/** Some calls, but too few for `answerRate` to mean anything — show the raw count instead of a %. */
export function isSparseCard(b: CardBreakdown): boolean {
  return b.total > 0 && b.answerRate === null;
}
