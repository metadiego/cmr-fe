// Which booking channels let a booking claim a patient with no owner, per center
// (`centers.portfolio_claim_channels`, cmr-be #744; spec docs/specs/patient-portfolio-owner.md).
// Front desk is never offered: the BE refuses it (owner rule, confirmed 28-nov-2026). Tested in
// claim-channels.test.ts.

/** The channels a center may tick, in the order shown. */
export const CLAIM_CHANNELS = ["callcenter", "webhook", "ia"] as const;
export type ClaimChannel = (typeof CLAIM_CHANNELS)[number];

const isOffered = (c: string): c is ClaimChannel => (CLAIM_CHANNELS as readonly string[]).includes(c);

/** A center's saved list, as the setting shows it: only the offered channels, in the offered order. */
export function claimChannelsOf(saved: readonly string[] | null | undefined): ClaimChannel[] {
  const set = new Set((saved ?? []).filter(isOffered));
  return CLAIM_CHANNELS.filter((c) => set.has(c));
}

/** Tick or untick one channel. */
export function toggleClaimChannel(current: readonly ClaimChannel[], channel: ClaimChannel, on: boolean): ClaimChannel[] {
  const set = new Set(current);
  if (on) set.add(channel);
  else set.delete(channel);
  return CLAIM_CHANNELS.filter((c) => set.has(c));
}
