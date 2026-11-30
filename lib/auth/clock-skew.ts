// Detects a client clock far from the server's by comparing a Supabase access token's `iat`
// (issued-at, set by the AUTH SERVER when it mints the token) against the local clock. A normal
// gap is a few seconds of network/processing latency; past the threshold the machine's own clock
// is wrong — root cause of the Vanesa Claudio incident (30-nov-2026, cmr-be-76): a fast local
// clock made every freshly-minted token read as already-expired, so the app refreshed immediately,
// rotating through refresh tokens until Supabase's reuse detection killed the session — repeating
// forever with no message telling her WHY. No network call: pure JWT payload decode.
const SKEW_THRESHOLD_S = 120;

export function decodeJwtIat(accessToken: string): number | null {
  const payload = accessToken.split(".")[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json.iat === "number" ? json.iat : null;
  } catch {
    return null;
  }
}

export function clockSkewSeconds(accessToken: string, nowMs: number = Date.now()): number | null {
  const iat = decodeJwtIat(accessToken);
  if (iat == null) return null;
  return Math.round(nowMs / 1000) - iat;
}

export function isClockSkewed(accessToken: string, nowMs?: number): boolean {
  const skew = clockSkewSeconds(accessToken, nowMs);
  return skew != null && Math.abs(skew) > SKEW_THRESHOLD_S;
}
