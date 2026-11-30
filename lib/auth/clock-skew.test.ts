import { test } from "node:test";
import assert from "node:assert/strict";

import { clockSkewSeconds, decodeJwtIat, isClockSkewed } from "./clock-skew.ts";

function fakeJwt(payload: Record<string, unknown>): string {
  const b64url = (s: string) =>
    Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${b64url(JSON.stringify({ alg: "HS256" }))}.${b64url(JSON.stringify(payload))}.sig`;
}

test("decodeJwtIat: reads iat out of a real-shaped JWT payload", () => {
  assert.equal(decodeJwtIat(fakeJwt({ iat: 1_700_000_000, exp: 1_700_003_600 })), 1_700_000_000);
});

test("decodeJwtIat: malformed tokens return null instead of throwing", () => {
  assert.equal(decodeJwtIat("not-a-jwt"), null);
  assert.equal(decodeJwtIat(""), null);
  assert.equal(decodeJwtIat("a.b"), null);
  assert.equal(decodeJwtIat(`${Buffer.from("{}").toString("base64")}.not-json.sig`), null);
});

test("clockSkewSeconds: the gap between local now and the token's own iat", () => {
  const token = fakeJwt({ iat: 1_700_000_000 });
  assert.equal(clockSkewSeconds(token, 1_700_000_005_000), 5);
  assert.equal(clockSkewSeconds(token, 1_699_999_990_000), -10);
});

test("isClockSkewed: a few seconds of latency is normal, minutes of drift is not", () => {
  const token = fakeJwt({ iat: 1_700_000_000 });
  assert.equal(isClockSkewed(token, 1_700_000_010_000), false);
  assert.equal(isClockSkewed(token, (1_700_000_000 + 300) * 1000), true);
  assert.equal(isClockSkewed(token, (1_700_000_000 - 300) * 1000), true);
});
