// Pure logic of the «Together» tab (handoff docs/specs/therapy-availability-setup-handoff.md §1.3):
// one row per therapy of the center crossed with the global rules, the checks the BE would answer as
// TOGETHER_INVALID, and the PUT body. Tested in together-form.test.ts.

import type { TogetherRule } from "../api/availability-model.ts";

/**
 * Every therapy slug of the center (in the given order), each with its rule or an empty one; then the
 * rules of slugs that are no therapy here (a renamed slug still shows, so it can be cleared).
 */
export function togetherRows(slugs: readonly string[], rules: readonly TogetherRule[]): TogetherRule[] {
  const bySlug = new Map(rules.map((r) => [r.serviceSlug, r]));
  const seen = new Set<string>();
  const out: TogetherRule[] = [];
  for (const s of slugs) {
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(bySlug.get(s) ?? { serviceSlug: s, with: [], maxAtOnce: null });
  }
  for (const r of rules) if (!seen.has(r.serviceSlug)) out.push(r);
  return out;
}

export type TogetherProblem = "selfPair" | "maxRequired" | "maxTooSmall";

/** What the BE would refuse, said before saving (resources.together.problem.<name>), else null. */
export function togetherInvalid(slug: string, withSlugs: readonly string[], max: string): TogetherProblem | null {
  if (withSlugs.includes(slug)) return "selfPair";
  const m = max.trim();
  if (withSlugs.length > 0 && m === "") return "maxRequired";
  if (m !== "" && (!/^\d+$/.test(m) || Number(m) < 2)) return "maxTooSmall";
  return null;
}

export function togetherBody(withSlugs: readonly string[], max: string): { with: string[]; maxAtOnce: number | null } {
  const m = max.trim();
  return { with: [...new Set(withSlugs)].sort(), maxAtOnce: m === "" ? null : Number(m) };
}
