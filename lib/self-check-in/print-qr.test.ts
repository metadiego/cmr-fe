import { test } from "node:test"
import assert from "node:assert/strict"

import { selfCheckInQrBodyHtml } from "./print-qr.ts"

test("selfCheckInQrBodyHtml: embeds the center name, date, QR image and instruction", () => {
  const html = selfCheckInQrBodyHtml({
    centerName: "CMR Caguas",
    dateLabel: "miércoles, 2 de diciembre de 2026",
    instruction: "Escanee para avisar que llegó",
    qrDataUrl: "data:image/png;base64,AAA",
  })
  assert.match(html, /CMR Caguas/)
  assert.match(html, /miércoles, 2 de diciembre de 2026/)
  assert.match(html, /Escanee para avisar que llegó/)
  assert.match(html, /src="data:image\/png;base64,AAA"/)
})

test("selfCheckInQrBodyHtml: escapes HTML in every field (never a raw injection point)", () => {
  const html = selfCheckInQrBodyHtml({
    centerName: "<script>x</script>",
    dateLabel: "<b>hoy</b>",
    instruction: "<img onerror=alert(1)>",
    qrDataUrl: "data:image/png;base64,AAA",
  })
  assert.doesNotMatch(html, /<script>/)
  assert.doesNotMatch(html, /<b>hoy<\/b>/)
  assert.doesNotMatch(html, /<img onerror=/)
  assert.match(html, /&lt;img onerror=alert\(1\)&gt;/)
})
