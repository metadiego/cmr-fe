import { test } from "node:test"
import assert from "node:assert/strict"

import { selfCheckInQrBodyHtml } from "./print-qr.ts"

const base = {
  headline: "¿Ya llegaste? Avísanos aquí",
  subheadline: "Arrived? Check in here",
  qrDataUrl: "data:image/png;base64,AAA",
  shortUrl: "cmr.example/check-in?c=1&t=2",
  steps: ["Escanea con tu teléfono", "Escribe tu teléfono", "Toca «Llegué»"] as [string, string, string],
  validToday: "Válido solo hoy, miércoles, 2 de diciembre de 2026.",
  firstVisitNote: "Si es tu primera visita, pasa por recepción.",
}

test("selfCheckInQrBodyHtml: embeds the headline, QR, all three steps and the date", () => {
  const html = selfCheckInQrBodyHtml(base)
  assert.match(html, /¿Ya llegaste\? Avísanos aquí/)
  assert.match(html, /Arrived\? Check in here/)
  assert.match(html, /src="data:image\/png;base64,AAA"/)
  assert.match(html, /Escanea con tu teléfono/)
  assert.match(html, /Escribe tu teléfono/)
  assert.match(html, /Toca «Llegué»/)
  assert.match(html, /Válido solo hoy, miércoles, 2 de diciembre de 2026\./)
  assert.match(html, /Si es tu primera visita, pasa por recepción\./)
  assert.match(html, /cmr\.example\/check-in\?c=1&amp;t=2/)
})

test("selfCheckInQrBodyHtml: numbers the three steps 1, 2, 3 in order", () => {
  const html = selfCheckInQrBodyHtml(base)
  const i1 = html.indexOf(">1<")
  const i2 = html.indexOf(">2<")
  const i3 = html.indexOf(">3<")
  assert.ok(i1 > -1 && i2 > i1 && i3 > i2, "steps must appear in 1, 2, 3 order")
})

test("selfCheckInQrBodyHtml: escapes HTML in every text field (never a raw injection point)", () => {
  const html = selfCheckInQrBodyHtml({
    ...base,
    headline: "<script>x</script>",
    steps: ["<img onerror=alert(1)>", "b", "c"],
  })
  assert.doesNotMatch(html, /<script>/)
  assert.doesNotMatch(html, /<img onerror=/)
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;/)
})
