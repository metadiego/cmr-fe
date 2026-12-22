# Handoff FE — Anular un paquete de sesiones sin uso (22-dic-2026)

**BE en producción desde el 22-dic (PR #952).** Spec BE: `cmr-be/docs/specs/anular-paquete-desde-frontdesk.md`.

## Qué hay que añadir

En la disponibilidad del paciente (ficha / patient-desk), junto a «Ajustar» de cada paquete, un botón
**«Anular paquete»** que solo se muestra si el paquete está `activo` y tiene 0 entregadas, 0 devueltas y
0 transferidas, y si el usuario tiene `frontdesk.availability.edit` (el mismo permiso del ajuste).

Al pulsar: modal con **motivo obligatorio** (mínimo 3 caracteres) y confirmación («Esto quita el paquete
de la disponibilidad del paciente; no toca la factura»).

## Llamada

`POST /api/v2/invoices/packages/{id}/void`  (v1: `POST /api/v1/facturas/paquetes/{id}/anular`)

Body: `{ "reason": "texto" }` (opcional `actorId`). Respuesta 201: el paquete con `status: "anulado"`
y `pendiente: 0` (campos de la respuesta REAL de v2: `id`, `status`, `totalSessions`, `deliveredSessions`,
`pendiente`).

Errores a mostrar tal cual al usuario:
- 400 «a reason is required to void a package» → falta el motivo.
- 400 «only an active package can be voided…» → ya no está activo.
- 400 «a package with N session(s) delivered, refunded or transferred cannot be voided; adjust it instead» →
  ofrecer «Ajustar» en su lugar.
- 404 → el paquete no es de un centro donde el usuario tiene el permiso.

Tras el 201, refrescar la disponibilidad del paciente (también llega un evento realtime
`entidad: 'disponibilidad'`, `accion: 'anulada'`).

## Etiquetas (labelKey)
`availability.voidPackage`, `availability.voidPackage.reason`, `availability.voidPackage.confirm`.
