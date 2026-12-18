// Parses the format dialog's "Sesión n/m" field for POST /frontdesk/sessions/:id/legacy-number
// (BE #625): a legacy patient with no invoice/package yet has staff type their session number
// straight off the printed sheet, and the BE catches the patient's availability up to it. Anything
// that isn't two whole numbers with 1 ≤ n ≤ m is not a session worth pushing — the dialog just
// prints as typed, same as before this feature existed.
export function parseLegacySessionNumber(value: string | null | undefined): { number: number; total: number } | null {
  const m = /^(\d+)\/(\d+)$/.exec((value ?? "").trim());
  if (!m) return null;
  const number = Number(m[1]);
  const total = Number(m[2]);
  if (number < 1 || total < 1 || number > total) return null;
  return { number, total };
}

/**
 * What a typed session number changes, for the confirmation the owner wants before it is sent (9-dec-2026,
 * session-number-always-applies): null when it changes nothing (same n/m as the system shows) or is not a
 * valid n/m. `from` is null when the system shows no session. Remaining sessions count today's: n/m leaves
 * m − n + 1 (the BE sets delivered = n − 1).
 */
export function sessionNumberChange(
  shown: string | null | undefined,
  typed: string | null | undefined,
): { from: string | null; to: string; remainingBefore: number | null; remainingAfter: number } | null {
  const next = parseLegacySessionNumber(typed);
  if (!next) return null;
  const prev = parseLegacySessionNumber(shown);
  if (prev && prev.number === next.number && prev.total === next.total) return null;
  return {
    from: prev ? `${prev.number}/${prev.total}` : null,
    to: `${next.number}/${next.total}`,
    remainingBefore: prev ? prev.total - prev.number + 1 : null,
    remainingAfter: next.total - next.number + 1,
  };
}

type SessionNumberAnswer = {
  applied: boolean;
  wouldApply?: boolean;
  created?: boolean;
  reason?: string | null;
  detail?: string | null;
  from?: string | null;
  labelParams?: Record<string, string | number | null> | null;
};

/**
 * Which catalogue message (under frontdesk.sessionNumber) and params describe a BE answer, and whether it
 * is good news. `shown` fills `from` when the BE could not read it (handoff: «use the number the screen
 * shows»); with no `from` at all, the «NoFrom» variant drops «de X». An unknown refusal falls back to
 * `reason.generic`, never an error.
 */
export function sessionNumberMessage(
  answer: SessionNumberAnswer,
  stage: "preview" | "result",
  shown: string | null | undefined,
): { key: string; params: Record<string, string | number>; ok: boolean } {
  const prev = parseLegacySessionNumber(shown);
  const from = answer.from ?? answer.labelParams?.from ?? (prev ? `${prev.number}/${prev.total}` : null);
  const params: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(answer.labelParams ?? {})) params[k] = v ?? "—";
  if (from) params.from = String(from);
  const good = stage === "preview" ? answer.wouldApply === true : answer.applied;
  if (good) {
    const base = answer.created ? (stage === "preview" ? "confirmCreate" : "created") : stage === "preview" ? "confirm" : "applied";
    return { key: !answer.created && !from ? `${base}NoFrom` : base, params, ok: true };
  }
  const reason = answer.reason ?? "";
  const known = ["invalid_number", "below_recorded", "no_package", "unchanged", "invoice_package"];
  const key =
    reason === "unsafe" && (answer.detail === "exceeds_total" || answer.detail === "package_closed")
      ? `reason.unsafe.${answer.detail}`
      : known.includes(reason)
        ? `reason.${reason}`
        : "reason.generic";
  return { key, params, ok: false };
}

/** The center layer with `frontdesk.sessionNumberCorrectsInvoicePackages` set, every other key of
 *  the layer (and of `frontdesk`) kept — the PUT replaces the whole layer. */
export function withInvoicePackagesSwitch<T extends { frontdesk?: Record<string, unknown> }>(layer: T, on: boolean): T {
  return { ...layer, frontdesk: { ...(layer.frontdesk ?? {}), sessionNumberCorrectsInvoicePackages: on } };
}
