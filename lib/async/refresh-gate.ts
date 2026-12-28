// One refresh at a time. Asking for a refresh while one runs does not start another: it marks «once
// more», and one more runs when the current one ends. So the last load always starts AFTER the last
// request, and a burst of live events costs two loads, not one each.
// See docs/specs/patient-desk-live-refresh.md.

/** A load older than this holds nobody back (a request that never answers). */
export const STALE_LOAD_MS = 10_000

export interface RefreshGate {
  /** True = start now. False = one is running; it will be followed by one more. */
  request(): boolean
  /** A load starts: returns its token and answers everything asked before it. */
  started(): number
  /** That load ended (well or not). True = run once more. */
  settled(token: number): boolean
  /** Asked once it is stale: true = it never answered and somebody is waiting, so start another. */
  overdue(token: number): boolean
}

export function createRefreshGate({
  staleAfterMs = STALE_LOAD_MS,
  now = Date.now,
}: { staleAfterMs?: number; now?: () => number } = {}): RefreshGate {
  let last = 0
  let runningSince: number | null = null
  let again = false
  return {
    request() {
      if (runningSince === null || now() - runningSince >= staleAfterMs) return true
      again = true
      return false
    },
    started() {
      runningSince = now()
      again = false
      return ++last
    },
    settled(token) {
      if (token !== last) return false
      runningSince = null
      return again
    },
    overdue: (token) => token === last && runningSince !== null && again,
  }
}
