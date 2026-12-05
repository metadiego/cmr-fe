// The «Enviar por SMS» popover takes one or more numbers separated by commas (or semicolons): the
// patient may want the schedule on a relative's phone too. Each number is its own send; the patient's
// number on file is never overwritten (the BE uses `phone` only as that send's destination). Pure:
// tested in sms-phones.test.ts.

const digitsOf = (phone: string) => phone.replace(/\D/g, "");

/** The distinct numbers typed, in order, trimmed; empty pieces dropped. Duplicates compare by digits. */
export function parseSmsPhones(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,;]/)) {
    const phone = raw.trim();
    const key = digitsOf(phone) || phone;
    if (!phone || seen.has(key)) continue;
    seen.add(key);
    out.push(phone);
  }
  return out;
}

/**
 * The number the confirmation checkbox certifies as the patient's OWN phone (owner, 05-dic-2026: it is
 * what later lets that number be trusted for phone self-check-in): the first one in the field, which
 * is where the patient's number is prefilled — or where staff correct it. `null` when nothing is typed
 * (the BE then texts the number on file, which is the patient's own: the checkbox certifies that one).
 */
export function ownPhoneToCertify(phones: string[], knownPhone: string | null | undefined): string | null {
  return phones[0] ?? (knownPhone?.trim() || null);
}
