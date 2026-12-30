import type { NumberStoryHeadlineKind } from "../api/number-story.ts";

// Pure helpers for the number-history sheet (cmr-be PR #1014,
// docs/specs/callcenter-historia-del-numero.md §3). The headline's i18n key depends on whether the BE
// could name a staff member — only `answered` and `called_back` mention one in their own text; when
// `staffName` is null, a `_unknown` variant of that key exists instead (never the person's name as an
// empty string).

const HEADLINE_KINDS_WITH_A_NAME = new Set<NumberStoryHeadlineKind>(["answered", "called_back"]);

/** The i18n key to use for a headline, under `callcenter.numberStory.headline.*`. */
export function numberStoryHeadlineKey(kind: NumberStoryHeadlineKind, staffName: string | null | undefined): string {
  const base = `callcenter.numberStory.headline.${kind}`;
  if (staffName || !HEADLINE_KINDS_WITH_A_NAME.has(kind)) return base;
  return `${base}_unknown`;
}

/** "Sonó en 2201, 2203" — the extensions a call's switchboard legs rang at, already deduplicated by
 *  the BE; joined for display, "—" when nobody was rung (a straight voicemail/assistant hop). */
export function ringingExtensionsText(rang: readonly string[]): string {
  return rang.length ? rang.join(", ") : "—";
}
