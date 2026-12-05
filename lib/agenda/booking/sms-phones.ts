// The «Enviar por SMS» popover takes one or more numbers separated by commas (or semicolons): the
// patient may want the schedule on a relative's phone too. Each number is its own send; the patient's
// number on file is never overwritten (the BE uses `phone` only as that send's destination). Pure:
// tested in sms-phones.test.ts.

/** The distinct numbers typed, in order, trimmed; empty pieces dropped. Duplicates compare by digits. */
export function parseSmsPhones(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(/[,;]/)) {
    const phone = raw.trim()
    const digits = phone.replace(/\D/g, "")
    if (!phone || seen.has(digits || phone)) continue
    seen.add(digits || phone)
    out.push(phone)
  }
  return out
}
