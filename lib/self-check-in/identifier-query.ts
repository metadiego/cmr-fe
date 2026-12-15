// Pure logic behind /check-in's search step (cmr-be #888, handoff-auto-registro-por-record.md):
// which field is enabled and what lookupSelfCheckIn is called with, per the center's identifier.
// Pulled out of components/self-check-in/check-in-flow.tsx so it is testable — that component is
// never executed by `npm test` (only lib/**/*.test.ts is).
import type { SelfCheckInIdentifier } from "../api/self-check-in.ts"

export function canSubmitIdentifierQuery(identifier: SelfCheckInIdentifier, query: string): boolean {
  if (identifier === "record") return query.trim().length > 0 && !/\s/.test(query)
  return query.length >= 10
}

export function identifierQueryParam(
  identifier: SelfCheckInIdentifier,
  query: string
): { phone?: string; record?: string } {
  return identifier === "record" ? { record: query.trim() } : { phone: query }
}
