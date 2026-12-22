// Channels whose same-day booking is born «presente» (handoff cita-del-mismo-dia-canales-config).
// The BE owns the list; this file only keeps the order stable and tolerates what the GET sends.

export const SAME_DAY_CHANNELS = ["frontdesk", "callcenter", "webhook", "ia"] as const;
export type SameDayChannel = (typeof SAME_DAY_CHANNELS)[number];

/** What the BE assumes when a center never set the list. */
export const DEFAULT_SAME_DAY_CHANNELS: SameDayChannel[] = ["frontdesk"];

/** The GET value as a clean list, or null when the BE does not send the field yet (hide and never send). */
export function readSameDayChannels(raw: unknown): SameDayChannel[] | null {
  if (raw === undefined) return null;
  if (!Array.isArray(raw)) return [...DEFAULT_SAME_DAY_CHANNELS];
  return SAME_DAY_CHANNELS.filter((c) => raw.includes(c));
}

/** Turns one channel on or off, keeping the canonical order and no duplicates. */
export function toggleSameDayChannel(list: readonly string[], channel: SameDayChannel, on: boolean): SameDayChannel[] {
  return SAME_DAY_CHANNELS.filter((c) => (c === channel ? on : list.includes(c)));
}
