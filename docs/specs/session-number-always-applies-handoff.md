# Handoff FE — La sesión «n/m» tecleada SIEMPRE corrige el paquete

BE: PR de cmr-be «La sesión n/m tecleada siempre corrige el paquete».
Spec del BE: `cmr-be/docs/specs/numero-de-sesion-del-formato-siempre-corrige.md`.
**Hasta que ese PR esté en producción, el endpoint responde con la forma VIEJA** (`{ applied, reason, packageId }`).

## Qué cambia
`POST /api/v1|v2/frontdesk/sessions/:id/legacy-number` (en español `/sesiones/:id/numero-legado`).
- Corrige **siempre** el paquete que descuenta la visita, en **cualquier servicio** (láser, Vit C,
  sueros…). Vale para paquetes del legado y para los nacidos de una factura. No hace falta la
  ventana de corrección del legado.
- `reportId` es **opcional**. Desde el menú de la celda del patient-desk se llama **sin** `reportId`.
  Desde el diálogo de Formatos se puede seguir mandando: solo elige el paquete de ese producto
  (láser `hilt` es TDSP30 y `mls` es TD01).
- Nuevo: `dryRun: true` hace una **vista previa**. Responde lo mismo pero NO escribe. Es para la
  confirmación previa.
- Queda registrado a nombre de la persona con sesión iniciada. Va al registro de cambios
  (acción `package_session_number`) y se puede deshacer desde ahí.

Cuerpo:
```json
{ "number": 11, "total": 12, "reportId": "hilt", "dryRun": true }
```
`reportId` y `dryRun` son opcionales. `number` y `total` son enteros de 1 a 500; fuera de rango el
BE responde 400 de validación.

## Flujo sugerido
1. El usuario teclea «n/m» → `POST … { number, total, dryRun: true }`.
2. Si `wouldApply === true`, mostrar la **confirmación** con `labelKey` + `labelParams`.
   Si `wouldApply === false`, mostrar el aviso del `reason` (tabla de abajo) y no preguntar.
3. Si confirma → el mismo `POST` sin `dryRun`. Mostrar el **aviso de resultado** (`labelKey` de la
   respuesta) y refrescar la celda y el hoja de la sesión (`GET /frontdesk/sessions/:id/sheet`).
4. Nunca bloquear la impresión: la respuesta siempre es 200 (salvo 400 de validación o 404).

## Forma REAL de la respuesta (dentro de `data` del sobre)
Capturada de la prueba de base de datos del BE (caso 102676: paquete 12 con 11 entregadas, tecleado 11/12):

**Vista previa (`dryRun: true`)**
```json
{
  "dryRun": true,
  "packageId": "999812b1-3714-4177-8ad3-32a763ba4243",
  "packageSource": "session",
  "from": null,
  "to": "11/12",
  "before": { "total": 12, "delivered": 11, "refunded": 0, "transferred": 0, "remaining": 1 },
  "actor": { "staffId": "0d7b4d70-…", "name": "Berkaira Concepcion" },
  "created": false,
  "sessionLinked": false,
  "productId": "fb160791-…",
  "productName": "Láser LI001",
  "sku": "LI001",
  "after": { "total": 12, "delivered": 10, "refunded": 0, "transferred": 0, "remaining": 2 },
  "changeReason": "Sesión 11/12 tecleada en el formato",
  "reason": null,
  "detail": null,
  "applied": false,
  "wouldApply": true,
  "labelKey": "frontdesk.sessionNumber.confirm",
  "labelParams": {
    "from": null, "to": "11/12", "product": "Láser LI001",
    "totalBefore": 12, "deliveredBefore": 11, "remainingBefore": 1,
    "totalAfter": 12, "deliveredAfter": 10, "remainingAfter": 2,
    "actorName": "Berkaira Concepcion"
  }
}
```
**Aplicado** (sin `dryRun`): igual, pero con `"dryRun": false`, `"applied": true` y
`"labelKey": "frontdesk.sessionNumber.applied"`.

Notas:
- `from` es lo que la visita mostraba para ese paquete (en producción, para 102676, sería «12/12»).
  En la captura de arriba es `null` porque la prueba simula la hoja. También llega `null` si la hoja
  no se pudo leer. En ese caso, usar el número que la pantalla ya muestra.
- En `/api/v2` las claves son **idénticas**: todas nacieron en inglés. El campo del motivo se
  llama `changeReason`, no `motivo`.
- `packageSource` puede ser `session`, `format_product`, `service_product`, `billing_group` o `created`.
- `created: true` significa que se creó un paquete sin factura: paciente solo del legado, en un
  servicio que lo permite. En ese caso `before` es `null`.
- `sessionLinked: true` significa que la visita estaba asistida y sin paquete, y quedó ligada al
  paquete.

## Textos (labelKeys) y texto sugerido en español
Los parámetros salen de `labelParams`.

| labelKey | Cuándo | Texto sugerido |
|---|---|---|
| `frontdesk.sessionNumber.confirm` | vista previa, se corregiría | «Vas a cambiar la sesión de {from} a {to}; corrige las sesiones que le quedan en su paquete {product} (de {remainingBefore} a {remainingAfter}) y quedará registrado a tu nombre ({actorName}).» |
| `frontdesk.sessionNumber.confirmCreate` | vista previa, se crearía el paquete | «Vas a registrar la sesión {to}: se crea el paquete {product} con {totalAfter} sesiones, {deliveredAfter} ya usadas (le quedan {remainingAfter}), y quedará registrado a tu nombre ({actorName}).» |
| `frontdesk.sessionNumber.applied` | aviso de resultado | «Cambiaste la sesión de {from} a {to}. Al paquete {product} le quedan {remainingAfter} sesiones (antes {remainingBefore}). Quedó registrado a nombre de {actorName}.» |
| `frontdesk.sessionNumber.created` | aviso de resultado, paquete creado | «Registraste la sesión {to}: se creó el paquete {product} con {totalAfter} sesiones; le quedan {remainingAfter}. Quedó registrado a nombre de {actorName}.» |

Si `from` es `null`, sustituir «de {from} a {to}» por «a {to}».

## `reason` cuando `applied: false` (slugs EXACTOS)
| `reason` | `detail` | labelKey | Texto sugerido |
|---|---|---|---|
| `invalid_number` | `null` | `frontdesk.sessionNumber.reason.invalid_number` | «El número de sesión no es válido: debe ser entre 1 y el total.» |
| `unsafe` | `exceeds_total` | `frontdesk.sessionNumber.reason.unsafe.exceeds_total` | «No se cambió: con devoluciones o transferencias el paquete {product} quedaría con más sesiones usadas que compradas.» |
| `unsafe` | `package_closed` | `frontdesk.sessionNumber.reason.unsafe.package_closed` | «No se cambió: el paquete {product} está anulado, devuelto o reemplazado.» |
| `below_recorded` | `null` | `frontdesk.sessionNumber.reason.below_recorded` | «No se cambió: el sistema ya registró más sesiones atendidas en el paquete {product} que las que dice el número.» |
| `no_package` | `no_product` · `service_not_enabled` · `patient_has_invoices` | `frontdesk.sessionNumber.reason.no_package` | «No se cambió: el paciente no tiene un paquete activo de este servicio.» |
| `unchanged` | `null` | `frontdesk.sessionNumber.reason.unchanged` | «El paquete ya dice {to}; no hay nada que cambiar.» |

`unsafe` y `below_recorded` son los nombres que el FE ya usaba. `package_closed`, `no_package` y
`unchanged` pueden ser nuevos para el FE. Si no los conoce, que muestre el texto genérico de
`no aplicado`, sin error.

En un rechazo, `before` trae el paquete si se encontró uno, y `after` es `null`.

## Registro de cambios (pantalla de historial)
Acciones nuevas que pueden aparecer, con `changeLog.action.<acción>`:
- `package_session_number`: «Sesión tecleada en el formato». Se puede deshacer.
- `package_session_number_undo`: «Se deshizo la sesión tecleada».
- `package_legacy_correction`: «Corrección de paquete del legado». La ventana del legado ahora
  también queda registrada.
- `package_legacy_purchase`: «Factura del legado anotada en el paquete».
- `package_correction`: «Corrección del paquete».

`entityType` es `session_package`.
