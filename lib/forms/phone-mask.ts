// A phone field's ###-###-#### mask (handoff .personal/handoff-autoregistro-telefono-con-mascara.md):
// pure digit/format logic, shared by every phone input in the app (components/kit/phone-input.tsx owns
// the cursor-position wiring, which needs a ref and can't be tested as pure logic).

/** Digits only, US-leading-1 dropped, capped at 10 — what a phone field actually stores and submits. */
export function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const trimmed = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return trimmed.slice(0, 10);
}

/** `digits` (already phoneDigits-clean) as `###-###-####`. A dash shows itself the moment its group of
 *  3 is complete — after the 3rd and the 6th digit — not only once the next digit arrives. */
export function formatPhoneMask(digits: string): string {
  const d = digits.slice(0, 10);
  if (d.length === 0) return "";
  if (d.length <= 3) return d.length === 3 ? `${d}-` : d;
  if (d.length <= 6)
    return d.length === 6 ? `${d.slice(0, 3)}-${d.slice(3)}-` : `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Where the cursor lands in `formatted` right after its Nth digit, past any dash that immediately
 *  follows it (0 = before the first) — so typing the next digit lands after a just-inserted dash, not
 *  before it. */
export function phoneMaskCursor(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      seen++;
      if (seen === digitCount) {
        let pos = i + 1;
        while (pos < formatted.length && !/\d/.test(formatted[pos])) pos++;
        return pos;
      }
    }
  }
  return formatted.length;
}
