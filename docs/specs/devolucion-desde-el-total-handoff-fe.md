# Handoff FE — Devolución desde el TOTAL (escribir la cifra final y que el sistema reparta)

> BE: `cmr-be/docs/specs/devolucion-desde-el-total.md` (PR cmr-be #938). Origen: D-000035 de
> Bayamón, acordada en 890 y el sistema tenía 881,75; hubo que repartir a mano. Dueño, 19-dic-2026:
> «que el usuario edite el total final y se calcule todo hacia atrás, prorrateado»; límites: «nunca
> más de lo pagado y el motivo obligatorio».

## Dónde

La pantalla viva de la devolución: `app/(app)/billing/invoices/[id]/returns/[devId]/page.tsx`, junto
a **Editar** (misma condición: `refund.status === "activa" && can("factura.refund.repair")`). Es un
atajo sobre el editor de líneas que ya existe (`refund-editor-body.tsx`, `refund-lines-editor.tsx`,
`refund-reimbursements-editor.tsx`): no se construye otro editor.

## Qué se construye

Un botón **«Fijar total»** (labelKey `refund.total.action`) que abre un panel/modal pequeño:

1. **Total final** (número, 2 decimales, > 0) y **Motivo** (obligatorio, máx. 500).
2. Al cambiar el total (debounce) se llama a la simulación y se muestra el reparto:
   - por línea: descripción (de `refund.lines`/`saldos` que ya tiene la pantalla), cantidad (no
     cambia), **monto anterior → monto nuevo**, impuesto;
   - reembolsos: forma de pago, anterior → nuevo;
   - `refundedAmount`, `refundedTax`, `simulation.reimbursementGap` y los `meta.warnings` con el mismo
     componente de avisos que usa el editor de líneas.
3. **Aplicar** llama al `PUT`; responde 428 `ACTION_REQUIRES_CONFIRMATION` → repetir con
   `X-Confirm-Action: refund.edit` (mismo flujo que el editor de líneas). Al terminar, `refresh()` del
   detalle y toast `refund.total.applied`.

## API (v2, `/api/v2`)

Simulación (no escribe):

```
POST /invoices/{invoiceId}/refunds/{refundId}/total/simulate?centerIds=…
{ "total": 890, "changeReason": "Acordado con la familia" }
```

Aplicar (escribe; 428 → `X-Confirm-Action: refund.edit`):

```
PUT /invoices/{invoiceId}/refunds/{refundId}/total?centerIds=…
{ "total": 890, "changeReason": "Acordado con la familia" }
```

Respuesta de la simulación (`data`; nombres verificados contra producción el 19-dic-2026):

```json
{
  "total": 890,
  "refundedAmount": 890,
  "refundedTax": 0,
  "lines": [
    { "invoiceItemId": "…", "invoiceItemComponentId": null, "quantity": 6,
      "previousAmount": 474.79, "amount": 479.23, "taxAmount": 0, "weight": 474.79 }
  ],
  "reimbursements": [ { "paymentMethodId": "…", "previousAmount": 881.75, "amount": 890 } ],
  "simulation": { "…": "igual que POST …/refunds/{id}/simulate: lines, packages, counters, stock, refundedAmount, refundedTax, type, invoiceStatus, reimbursementGap, blocks" }
}
```

`meta.warnings`: los mismos avisos del editor de líneas (`exceedsRefundable`, `amountAboveLine`, …).

El `PUT` responde como el `PUT` de edición por líneas más `total` y `reimbursements`.

### Errores

| código | cuándo | labelKey |
|---|---|---|
| `REFUND_TOTAL_EXCEEDS_PAID` (400) | total + otras devoluciones activas > lo pagado; trae `total`, `otherRefunds`, `paid` | `refund.total.exceedsPaid` |
| `REFUND_TOTAL_INVALID` (400) | total ≤ 0 | `refund.total.invalid` |
| `REFUND_TOTAL_REASON_REQUIRED` (400) | motivo vacío (la validación del DTO ya lo para antes) | `refund.total.reasonRequired` |
| `REFUND_TOTAL_NO_LINES` (400) | la devolución no tiene líneas | `refund.total.noLines` |
| `REFUND_NOT_ACTIVE` (400) | devolución anulada | `refund.notActive` |
| `REFUND_EDIT_BLOCKED` (400) | una regla del centro bloquea (igual que el editor) | `refund.edit.blocked` |

Mostrar el mensaje de `REFUND_TOTAL_EXCEEDS_PAID` con la cifra pagada: «Lo pagado de esta factura es
$X; no se puede devolver más».

## i18n (es/en)

`refund.total.action` («Fijar total» / «Set total»), `refund.total.title`, `refund.total.amount`
(«Total final»), `refund.total.reason` («Motivo»), `refund.total.previous` («Antes»),
`refund.total.new` («Ahora»), `refund.total.apply`, `refund.total.applied` («Total aplicado»),
`refund.total.exceedsPaid`, `refund.total.invalid`, `refund.total.reasonRequired`,
`refund.total.noLines`.

## Permisos

Mismo permiso que el editor: `factura.refund.repair` (alias de `invoice.refund.repair`; lo tienen
Recepción, Facturación, Facturación e Inventario, Gerente y Administrador). Simular solo necesita
`invoice.read`.

## Cómo verificar

Bayamón, factura S242949, devolución D-000035 (hoy 890): simular 895 debe mostrar 481,92 y 413,08
y un reembolso Care Credit de 895; simular 8.000 debe responder `REFUND_TOTAL_EXCEEDS_PAID` con
`paid` 6240 (lo pagado son los pagos activos de tipo pago, sin contar reembolsos). No aplicar sobre esa devolución sin que lo pida el dueño.
