import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// next-themes' `setTheme` is a NEW function every time the theme changes. An effect that depends on it
// re-reads the profile on each switch, gets the theme from before the save, and flips the screen back
// (seen in production, 2026-12-28).
test("the provider never re-reads the profile because the theme changed", () => {
  const source = readFileSync("components/presentation-provider.tsx", "utf8");
  const fetchEffect = source.split("React.useEffect(").find((part) => part.includes("getMyPreferences()"));
  assert.ok(fetchEffect, "the profile fetch moved: point this test at it");
  assert.match(fetchEffect, /\},\s*\[\]\s*\)/);
  assert.doesNotMatch(fetchEffect, /\bsetTheme\b/);
});
