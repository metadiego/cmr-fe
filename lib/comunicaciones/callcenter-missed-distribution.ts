// Pure helpers for the "Reparto de perdidas" editor and the stale-reassign/move tools (cmr-be #917,
// handoff-perdidas-pesos-y-reasignacion.md). Same ranges the BE validates (missed-distribution.store.ts):
// weight 0..100 (step 0.5), staleDays 0..30 (integer, 0 = off), staleMaxPerPass 1..500 (integer).

export const MISSED_WEIGHT_MIN = 0;
export const MISSED_WEIGHT_MAX = 100;
export const MISSED_STALE_DAYS_MIN = 0;
export const MISSED_STALE_DAYS_MAX = 30;
export const MISSED_STALE_PER_PASS_MIN = 1;
export const MISSED_STALE_PER_PASS_MAX = 500;
// cmr-be #979, handoff-perdidas-no-interesado.md §4: 0 = forever (the default).
export const MISSED_DO_NOT_CALL_DAYS_MIN = 0;
export const MISSED_DO_NOT_CALL_DAYS_MAX = 3650;

export function isValidMissedWeight(w: number): boolean {
  return Number.isFinite(w) && w >= MISSED_WEIGHT_MIN && w <= MISSED_WEIGHT_MAX;
}

export function isValidMissedStaleDays(n: number): boolean {
  return Number.isInteger(n) && n >= MISSED_STALE_DAYS_MIN && n <= MISSED_STALE_DAYS_MAX;
}

export function isValidMissedStaleMaxPerPass(n: number): boolean {
  return Number.isInteger(n) && n >= MISSED_STALE_PER_PASS_MIN && n <= MISSED_STALE_PER_PASS_MAX;
}

export function isValidMissedDoNotCallDays(n: number): boolean {
  return Number.isInteger(n) && n >= MISSED_DO_NOT_CALL_DAYS_MIN && n <= MISSED_DO_NOT_CALL_DAYS_MAX;
}

/** Her weight over the weights of the operators on duty TODAY (handoff: "peso / suma de pesos de las
 *  de turno") — informational only, the same formula for every row, on duty or not. `null` with no
 *  denominator (nobody on duty, or every one of them excluded at weight 0). */
export function estimatedSharePercent(
  weight: number,
  operators: readonly { weight: number; onDuty: boolean }[],
): number | null {
  const total = operators.filter((o) => o.onDuty).reduce((s, o) => s + o.weight, 0);
  if (!total) return null;
  return Math.round((weight / total) * 1000) / 10;
}

/** Only the rows whose edited weight actually differs from the saved one (PUT sends only what
 *  changed; the rest of the organization row keeps its value). */
export function changedMissedWeights(
  original: readonly { staffId: string; weight: number }[],
  edited: ReadonlyMap<string, number>,
): { staffId: string; weight: number }[] {
  const out: { staffId: string; weight: number }[] = [];
  for (const o of original) {
    const w = edited.get(o.staffId);
    if (w !== undefined && w !== o.weight) out.push({ staffId: o.staffId, weight: w });
  }
  return out;
}

export type MissedShareDiffTone = "over" | "under" | null;

/** "Entregado / Objetivo" color (handoff §5): over the target by more than 5 points = amber (she is
 *  getting more than her share), under by more than 5 = blue. `null` with no target (excluded or out
 *  of the pool) or within the ±5 band. */
export function missedShareDiffTone(shareOfAssigned: number, targetShare: number | null): MissedShareDiffTone {
  if (targetShare == null) return null;
  const diff = shareOfAssigned - targetShare;
  if (diff > 5) return "over";
  if (diff < -5) return "under";
  return null;
}
