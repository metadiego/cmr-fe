# Handoff FE — El número de sesión tecleado NO corrige paquetes de facturas nuevas (por centro)

BE: PR de cmr-be «feat(frontdesk): a typed session number never corrects an invoice package unless the
center switches it on». Spec del BE: `cmr-be/docs/specs/numero-de-sesion-del-formato-siempre-corrige.md`,
sección «Paquetes nacidos de una factura de este sistema (dueño, 18-dic-2026)».

## Qué cambia en el BE (ya en producción cuando leas esto)
`POST /api/v1|v2/frontdesk/sessions/:id/legacy-number` (y la vista previa con `dryRun: true`)
responde un motivo NUEVO cuando el paquete que la visita descuenta nació de una **factura de este
sistema** y el centro no activó el interruptor:

```json
{
  "applied": false,
  "dryRun": true,
  "wouldApply": false,
  "reason": "invoice_package",
  "detail": null,
  "labelKey": "frontdesk.sessionNumber.reason.invoice_package",
  "labelParams": {
    "from": "1/6", "to": "2/3", "product": "Ondas de Choque",
    "totalBefore": 6, "deliveredBefore": 0, "remainingBefore": 6,
    "totalAfter": null, "deliveredAfter": null, "remainingAfter": null,
    "actorName": "Milka Caballero"
  },
  "packageId": "31accbe0-…", "packageSource": "session",
  "productId": "…", "productName": "Ondas de Choque", "sku": "ONDCH01",
  "from": "1/6", "to": "2/3",
  "before": { "total": 6, "delivered": 0, "refunded": 0, "transferred": 0, "remaining": 6 },
  "after": null, "created": false, "sessionLinked": false,
  "actor": { "staffId": "…", "name": "Milka Caballero" },
  "changeReason": null
}
```
(Forma tomada de la prueba de base de datos del BE; `from` puede venir `null` si el BE no pudo leer lo
que mostraba la celda, como con los demás motivos.)

Los paquetes del legado, los creados por el formato (sin factura) y los de facturas copiadas del
legado se siguen corrigiendo exactamente como hasta ahora: para ellos nada cambia.

## Qué hace falta en el FE
1. **`lib/frontdesk/legacy-session-number.ts`**: añadir `"invoice_package"` a la lista `known` de
   `sessionNumberMessage`, para que resuelva `reason.invoice_package` en vez de `reason.generic`.
   Actualizar `legacy-session-number.test.ts` con el caso.
2. **Etiquetas** (`messages/es.json` y `messages/en.json`, bajo `frontdesk.sessionNumber.reason`):
   - es `invoice_package`: «No se cambió: el paquete {product} nació de una factura de este sistema y
     lo vendido no se corrige con el número tecleado. Si hay que ajustar sus sesiones, se hace desde
     facturación (corrección de entregadas).»
   - en `invoice_package`: "Not changed: the {product} package was born from an invoice of this
     system, and what was sold is not corrected by a typed number. To adjust its sessions use
     billing (delivered-sessions correction)."
3. **Opcional, pantalla de preferencias del centro**: un interruptor «El número de sesión tecleado
   corrige paquetes de facturas nuevas» que escribe `frontdesk.sessionNumberCorrectsInvoicePackages`
   (boolean) en la capa del centro: `GET /api/v2/preferences/center/:id` → añadir la clave al objeto
   `frontdesk` → `PUT /api/v2/preferences/center/:id` con `{ "config": <capa entera> }`. Permiso
   `preferences.update`. Apagado (sin valor o `false`) en los dos centros hoy. Misma mecánica que
   `frontdesk.attendRequiresPackage`, que ya existe en esa capa.

## Cómo verificarlo
- Bayamón, una visita cuyo paquete venga de una factura de este sistema (p. ej. récord 102676, Ondas
  de Choque): teclear «2/3» en la celda → debe salir el aviso del motivo `invoice_package` y la
  disponibilidad no debe moverse.
- La misma acción sobre un paquete del legado (récord 99212, EMTT) sigue corrigiendo como antes.
