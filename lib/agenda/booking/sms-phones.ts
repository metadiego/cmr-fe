// The «Enviar por SMS» popover takes one or more numbers separated by commas (or semicolons): the
// patient may want the schedule on a relative's phone too. Each number is its own send; the patient's
// number on file is never overwritten (the BE uses `phone` only as that send's destination). Pure:
// tested in sms-phones.test.ts.

import type { PatientPhone, PhonePayload } from "../../patients/phone-list.ts";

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
 * patient's primary phone (`PUT /patients/:id`). A save of `phones` REPLACES the whole list, so every
 * stored number goes back with it: a number already on file (same last 10 digits) is made primary,
 * any other is added as the primary. `null` when nothing is typed (nothing to save).
 */
export function qrPhoneUpdate(typed: string[], stored: readonly PatientPhone[]): { phones: PhonePayload[] } | null {
  const first = typed[0];
  if (!first) return null;
  const key = (n: string) => digitsOf(n).slice(-10);
  const known = stored.some((p) => key(p.number) === key(first));
  const kept = stored.map((p) => ({ number: p.number, label: p.label, whatsapp: p.whatsapp, primary: known && key(p.number) === key(first) }));
  return { phones: known ? kept : [{ number: first, label: null, whatsapp: false, primary: true }, ...kept] };
}
