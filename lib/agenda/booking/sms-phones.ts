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
 * «Válido para auto registro QR» (owner, 05-dic-2026): when ticked, the FIRST number typed becomes the
 * patient's main phone on file (`PUT /patients/:id`), and the preferred phone points back to it —
 * otherwise a `casa`/`oficina`/`whatsapp` preference would keep the prefill and the SMS on the old
 * number. Field names copied from a real v2 GET. `null` when nothing is typed (nothing to save).
 */
export function qrPhoneUpdate(phones: string[]): { phone: string; preferredPhone: "principal" } | null {
  return phones[0] ? { phone: phones[0], preferredPhone: "principal" } : null;
}
