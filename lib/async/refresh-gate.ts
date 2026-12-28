// One refresh at a time. Asking for a refresh while one runs does not start another: it marks «once
// more», and one more runs when the current one ends. So the last load always starts AFTER the last
// request, and a burst of live events costs two loads, not one each.
// See docs/specs/patient-desk-live-refresh.md.

export interface RefreshGate {
  /** True = start now. False = one is running; it will be followed by one more. */
  request(): boolean
  /** A load starts: returns its token and answers everything asked before it. */
  started(): number
  /** That load ended (well or not). True = run once more. */
  settled(token: number): boolean
}

export function createRefreshGate({
  // A load older than this holds nobody back (a request that never answers).
  staleAfterMs = 10_000,
  now = Date.now,
}: { staleAfterMs?: number; now?: () => number } = {}): RefreshGate {
  let last = 0
  let runningSince: number | null = null
  let again = false
  return {
    request() {
      if (runningSince === null || now() - runningSince > staleAfterMs) return true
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
  }
}
