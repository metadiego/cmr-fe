// Yellow, non-blocking warning: a line's SESSIONS don't match cantidad × (sessionsPerUnit ?? 1).
// Handoff aviso-sesiones-distintas-a-cantidad (owner, 04-dic-2026 — invoice 245957, Bayamón record
// 103411: cantidad 9, 12 sessions typed into the line's own "sesiones" column). Multiplier lines
// (laser áreas×días) compute their own sessions already and are never compared — the exception is
// the line itself, not the product: a package line carries its multipliers in `hasMultipliers`.

export interface SessionsMismatchLine {
  quantity: number;
  sessions: number | null | undefined;
  sessionsPerUnit?: number | null;
  hasMultipliers?: boolean;
}

export interface SessionsMismatch {
  expected: number;
  actual: number;
}

export function sessionsMismatch(line: SessionsMismatchLine): SessionsMismatch | null {
  if (line.hasMultipliers) return null;
  if (line.sessions == null) return null;
  const qty = Math.max(1, Math.floor(line.quantity) || 1);
  const expected = qty * (line.sessionsPerUnit ?? 1);
  if (expected === line.sessions) return null;
  return { expected, actual: line.sessions };
}
