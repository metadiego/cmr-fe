// The patient's owner (portfolio owner, cmr-be #744): the pure checks of the «change owner» dialog and
// the label of each history reason. Spec docs/specs/patient-portfolio-owner.md. Tested in
// portfolio-owner.test.ts.

/** The function slug of the people who may be a patient's owner in the pickers («Operadora», owner 28-nov-2026). */
export const OPERATOR_FUNCTION = "operator";

/** The functions of the people who book appointments («Agendada por»: front desk and operators, owner 28-nov-2026). */
export const BOOKER_FUNCTIONS = ["front_desk", OPERATOR_FUNCTION] as const;

/** The Select value that means «no owner» (sent as null). */
export const NO_OWNER = "__none__";

/** The BE refuses a shorter note (400 PORTFOLIO_NOTE_REQUIRED): a change explains itself. */
export const NOTE_MIN_LENGTH = 10;

/** Rule 8: empty is «missing» (disables), filled but invalid is a reason, the same owner blocks. */
export function ownerChangeCheck(f: { owner: string; note: string; currentOwnerId: string | null }) {
  const note = f.note.trim();
  const filled = { owner: f.owner !== "", note: note !== "" };
  const shortNote = filled.note && note.length < NOTE_MIN_LENGTH;
  const chosen = f.owner === NO_OWNER ? null : f.owner;
  const sameOwner = filled.owner && chosen === (f.currentOwnerId ?? null);
  return { filled, shortNote, sameOwner };
}

/** What the PUT carries as `ownerId`. */
export function ownerIdToSend(owner: string): string | null {
  return owner === NO_OWNER ? null : owner;
}

const REASONS = new Set([
  "first_booking",
  "manual",
  "bulk_manual",
  "owner_deactivated",
  "merge",
  "legacy_link",
  "backfill",
  // cmr-be #900/#901: a patient with no active owner booked after being marked «Contactado» from the
  // missed-calls screen — they pass to the operator who claimed them.
  "contact_claim",
]);

/** The message key (namespace `patients`) of a history reason; a reason this FE does not know yet reads «Other». */
export function reasonKey(reason: string): string {
  return `portfolio.reason.${REASONS.has(reason) ? reason : "other"}`;
}
