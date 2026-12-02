// The public /check-in page has ONE input for "teléfono o récord" (handoff
// .personal/handoff-autoregistro-qr-diario.md §FE.2), but the BE's lookup takes them as separate
// query params. Heuristic: strip common phone formatting (spaces, parens, dashes) — if what's left
// is 7+ digits and nothing but digits, it's a phone; a record number in this clinic is shorter
// (seen: 4213, 15716, 103259) and typed with no formatting at all.
export function selfCheckInQueryParam(value: string): { phone: string } | { record: string } {
  const trimmed = value.trim();
  const stripped = trimmed.replace(/[\s()-]/g, "");
  const isPhone = stripped.length >= 7 && /^\d+$/.test(stripped);
  return isPhone ? { phone: stripped } : { record: trimmed };
}
