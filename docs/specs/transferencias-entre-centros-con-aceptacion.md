# Handoff FE — Transferencias entre centros: efectivas cuando el destino las acepta

**Para:** cmr-fe. **BE:** cmr-be #813 (en producción desde el 02-dic-2026 ~20:50 AST). Inventario: #815 (se
añade aquí cuando esté en producción).
**Spec BE:** `cmr-be/docs/specs/transferencias-entre-centros-con-aceptacion.md`.

## Qué cambió (URGENTE)

Decisión del dueño: toda transferencia **entre centros** solo es efectiva cuando el responsable del centro
**destino** la acepta. Mientras tanto las sesiones quedan **congeladas**: no se pueden usar ni en el origen
ni en el destino.

**Desde ya**, cada pase a otro centro (pestaña «Transferir tratamiento», mismo paciente + otro centro) y
cada transferencia de paquete a otro centro **nace pendiente**. Hoy no hay pantalla para aceptarlas, así
que hay que construir:

1. el estado «Pendiente de aceptar» en la pestaña «Transferir tratamiento», con **Cancelar** para el origen;
2. la bandeja «Transferencias por aceptar», con **Aceptar** y **Rechazar**;
3. la entrada de menú hacia la bandeja, visible **por permiso** (sin roles ni centros soldados).

Lo que es entre pacientes del **mismo** centro sigue siendo inmediato.

## Permisos

| Acción | Permiso | Dónde se comprueba |
|---|---|---|
| Ver la bandeja | `invoice.transfer.accept` (y, con #815, `inventory.receive`) | centros donde lo tiene |
| Aceptar / rechazar un pase o una transferencia | `invoice.transfer.accept` | centro **destino** |
| Cancelar un pase | `patients.center.transfer` | centro **origen** |
| Cancelar una transferencia de paquete | `invoice.transfer` | centro **origen** |

`invoice.transfer.accept` nació concedido a Recepción, Facturación, Facturación e Inventario, Gerente y
Administrador (leído en producción). Quién lo tiene es dato. La entrada de menú y los botones se muestran
**por estos permisos**.

## Endpoints (v2)

En v2 el cuerpo usa `reason`; el traductor lo convierte en `motivo`.

- `POST /api/v2/patients/:id/transfer-to-center` `{ centerId, reason?, items? }`: **pide** el pase.
- `POST /api/v2/patients/center-transfers/:moveId/accept`: lo acepta el destino.
- `POST /api/v2/patients/center-transfers/:moveId/reject` `{ reason }`: lo rechaza el destino. El motivo es obligatorio.
- `POST /api/v2/patients/center-transfers/:moveId/cancel` `{ reason }`: lo cancela el origen. El motivo es obligatorio.
- `GET /api/v2/transfers/incoming?centerIds=`: la bandeja.
- `POST /api/v2/transfers/:id/accept | reject | cancel`: lo mismo para una transferencia de paquete **suelta**.
  Una transferencia que forma parte de un pase responde 400 `TRANSFER_PART_OF_CENTER_MOVE`: se responde con el pase.
- `GET /api/v2/patients/:id/center-transfers`: el historial de pases, que ahora incluye los pendientes.

### Respuestas REALES capturadas en producción (v2, 02-dic)

`GET /transfers/incoming` (hoy no hay nada pendiente):
```json
{ "data": [], "meta": { "activeClinicId": "…", "clinicScope": "…", "requestId": "…", "tenant": "…", "timestamp": "…" } }
```

`GET /patients/dbffedee…/center-transfers` (Santos, un salto ya aplicado). Campos nuevos: `status`,
`resolvedAt`, `resolvedBy`, `resolutionReason`.
```json
{
  "id": "79ce0b29-…", "at": "2026-12-02T15:42:07.744Z",
  "from": { "clinicId": "ef6f…", "center": "CMR Bayamon", "patientId": "90b4…", "medicalRecordNumber": "103058",
            "patient": { "id": "90b4…", "medicalRecordNumber": "103058", "name": "RAMIREZ RODRIGUEZ, SANTOS" } },
  "to":   { "clinicId": "5f98…", "center": "CMR Caguas", "patientId": "dbff…", "medicalRecordNumber": "103058",
            "patient": { "id": "dbff…", "medicalRecordNumber": "103058", "name": "RAMIREZ RODRIGUEZ, SANTOS" } },
  "chartCreated": true,
  "packages": [ { "sessions": 3, "productId": "1b34…", "sourcePackageId": "033a…",
                  "treatmentTransferId": "7a73…", "destinationPackageId": "1e93…" } ],
  "sessions": 3, "reason": "Se atiende en Caguas (orden del dueño, 02-dic-2026)",
  "status": "aplicada", "resolvedAt": null, "resolvedBy": null, "resolutionReason": null,
  "actor": { "staffId": "64b1…", "name": "Lisandro Arciles" }
}
```
En un salto **pendiente**: `status: "pendiente"`; `to.patientId` es `null` si la ficha se creará al aceptar;
`packages[].destinationPackageId` es `null`. Al resolverse, `resolvedBy` vale `{ staffId, name }`.

`POST /patients/dbffedee…/transfer-to-center/simulate` `{ centerId: Bayamón }` (prueba que no escribe nada):
```json
{ "patient": { "id": "dbff…", "name": "RAMIREZ RODRIGUEZ SANTOS", "medicalRecordNumber": "103058", "clinicId": "5f98…" },
  "destination": { "clinicId": "ef6f…", "name": "CMR Bayamon" },
  "chart": { "action": "use", "id": "90b4…", "medicalRecordNumber": "103058" },
  "packages": [ { "id": "1e93…", "product": "Plaquex 50mg/ml 10Pack", "pending": 3, "sessions": 3 } ],
  "sessions": 3, "futureBookings": 0, "conflict": null }
```

### Formas que salen del CÓDIGO (todavía NO capturadas en vivo)

Copiar los nombres de la respuesta real en cuanto exista el primer pendiente.

**Pedir el pase** (`transfer-to-center`) ahora responde:
```json
{ "status": "pendiente", "moveId": "…",
  "chart": { "id": null, "medicalRecordNumber": "103058", "created": false },
  "transferencias": [ { "id": "…", "estado": "pendiente", "paqueteDestinoId": null, "sesiones": 3, … } ] }
```
`chart.id` es la ficha que se usará si ya existe, o `null` si se creará al aceptar. Las claves internas de
`transferencias` pasan por el traductor v2: tomarlas de la respuesta real.

**Aceptar el pase** responde `{ "status": "aplicada", "moveId", "chart": { id, medicalRecordNumber, created }, "transferencias": [...] }`.

**Rechazar o cancelar el pase** responde `{ "status": "rechazada" | "cancelada", "moveId" }`.

**Fila de la bandeja:**
```json
{ "kind": "patient_move" | "treatment",
  "id": "…",
  "requestedAt": "…",
  "source": { "clinicId": "…", "center": "CMR Bayamon" },
  "destination": { "clinicId": "…", "center": "CMR Caguas" },
  "patient": { "id": "…", "name": "RAMIREZ, SANTOS", "record": "103058" },
  "items": [ { "product": "Plaquex 50mg/ml 10Pack", "sessions": 3 } ],
  "sessions": 3, "reason": "…",
  "requestedBy": { "staffId": "…", "name": "…" } }
```
En v2, `record` probablemente salga como `medicalRecordNumber` (traductor global): **verificar**. Si
`kind = patient_move`, el `id` es el `moveId` y se responde por `/patients/center-transfers/:moveId/...`. Si
`kind = treatment`, se responde por `/transfers/:id/...`.

**Aviso (campanita):** al pedir se crea una alerta en el centro destino, con
`metadata.labelKey` = `transfers.incoming.patientMoveNotice` (pase) o `transfers.incoming.treatmentNotice`
(paquete), y `metadata.transferId`. Se cierra sola al responder.

## Errores a traducir (labelKey)

- `PATIENT_MOVE_PENDING` (409): el paciente ya tiene un pase esperando. Trae `moveId`: llevar al usuario a él.
- `PATIENT_MOVE_NOT_PENDING` / `TRANSFER_NOT_PENDING` (400): ya se respondió; recargar.
- `TRANSFER_REASON_REQUIRED` (400): falta el motivo.
- `TRANSFER_SOURCE_NOT_ACTIVE` (400): el paquete de origen ya no está activo; solo queda rechazar o cancelar.
- `TRANSFER_PART_OF_CENTER_MOVE` (400): responder el pase, no el paquete suelto.
- `TRANSFER_PENDING_ON_PACKAGE` (409, cambio de protocolo): primero hay que resolver la transferencia pendiente.
- `PATIENT_RECORD_HELD_IN_CENTER` / conflicto (409) al aceptar: el pase sigue pendiente; el destino puede fusionar o rechazar.

labelKeys nuevos: `transfers.notPending`, `transfers.sourceNotActive`, `transfers.partOfCenterMove`,
`transfers.pendingOnPackage`, `patients.centerTransfer.pending`, `patients.centerTransfer.notPending`.

## Pantallas

1. **Pestaña «Transferir tratamiento»** (origen):
   - Tras «Pasar a ese centro», mostrar el pase como **«Pendiente de aceptar por <centro>»**. Leerlo del
     historial: `status: "pendiente"`.
   - Botón **Cancelar**, con motivo obligatorio, visible con `patients.center.transfer`.
   - Los paquetes congelados ya no salen como pendientes: el BE los cuenta como transferidos.
2. **«Transferencias por aceptar»**:
   - Una bandeja para todo, ordenada del más antiguo al más reciente.
   - Cada fila muestra origen → destino, paciente (nombre y récord), productos y sesiones, motivo, quién lo pidió y cuándo.
   - Botones **Aceptar** y **Rechazar** (motivo obligatorio para rechazar).
   - Recargar al responder.
3. **Menú:** la entrada «Transferencias por aceptar» se muestra si la persona tiene `invoice.transfer.accept`
   (con #815 también `inventory.receive`). Un contador de pendientes es opcional: `data.length` de la bandeja.

## ¿Se pierde algo si se acepta días después?

No. El pase pendiente guarda:
- la ficha de origen, el centro destino, la ficha destino si ya existía (o el récord con el que se creará);
- cada transferencia de paquete con su paquete, producto y sesiones;
- el motivo, quién lo pidió y cuándo.

Al aceptar:
- **la ficha del destino se vuelve a buscar**: si la persona consiguió ficha allí mientras tanto, se usa esa y no se crea otra;
- las sesiones congeladas se hacen efectivas en el destino;
- se escribe el salto con quién aceptó;
- la cartera se pasa entonces, según el dueño **actual** de la ficha de origen.

Si el paquete de origen se anuló entretanto, la aceptación responde `TRANSFER_SOURCE_NOT_ACTIVE` y solo
queda rechazar o cancelar. Un cambio de protocolo sobre un paquete congelado se impide (409).

## FE hecho (2-dic-2026)

- Pestaña «Transferir tratamiento»: el pase pedido avisa «queda pendiente de aceptar por <centro>». Los saltos pendientes
  salen en «Traslados de centro» con «Pendiente de aceptar por <centro>» y «Cancelar el pase» (motivo obligatorio).
  Este botón se ve si se tiene `patients.center.transfer` en el centro ORIGEN. Las transferencias de paquete pendientes
  del historial se cancelan con `invoice.transfer`.
- Bandeja `/patients/incoming-transfers` (`components/transfers/incoming-transfers.tsx`):
  - del más antiguo al más reciente;
  - Aceptar (con confirmación) y Rechazar (con motivo), solo en las filas cuyo destino es un centro donde se acepta.
- Campanita: usa `metadata.labelKey`, si viene, para el texto, y enlaza a la bandeja.
- Menú: `incoming-transfers` en `lib/nav/manifest.ts`; la fila del catálogo la pone el BE.
- Supuesto, sin ver en vivo: el `id` del salto es el `moveId`, y la fila de la bandeja tiene la forma que da el código del BE.

## Pedido del dueño para inventario (#815)

La recepción de inventario se acepta de una de estas formas:
- total;
- parcial;
- bajo observación, cuando no llegó completa.

Además se puede rechazar algún producto, y de todo queda rastro. El inventario entra al destino y sale del origen justo
al aceptar.

## Inventario (cmr-be #815, en producción desde el 02-dic ~21:20 AST)

- La misma bandeja `GET /api/v2/transfers/incoming` lista también las transferencias de **inventario** entre
  centros (`kind: "inventory"`, `patient: null`, ítems con `quantity`). Salen para quien tiene
  `inventory.receive` en el destino. Cada tipo se filtra por su propio permiso: quien solo tiene
  `inventory.receive` no ve pases de pacientes, y al revés.
- Se responden con las puertas de inventario de siempre: `POST /api/v2/inventory/transfers/:id/receive`
  (total o parcial por línea) y `/reject` `{ motivo }`.
- **Nuevo:** `POST /api/v2/inventory/transfers/:id/cancel` `{ reason }` para el **origen**
  (`inventory.transfer` allí): el stock vuelve al almacén de origen.
- Entre almacenes del **mismo** centro no salen en la bandeja. `requiereRecepcion=false` solo vale dentro
  de un centro.
- **Menú:** fila `incoming-transfers` creada en producción (padre `g-agenda`, orden 7, permiso
  `invoice.transfer.accept`). Quien solo tiene `inventory.receive` no la ve por ahora. Decidir si se añade
  otra fila o si la pantalla vive también en Inventario.

**Respuesta REAL** (v2, 02-dic, bandeja de Caguas; hay 2 pendientes reales de Bayamón):
```json
{ "kind": "inventory", "id": "84402804-…", "requestedAt": "2026-12-02T15:46:45.269Z",
  "source": { "clinicId": "ef6f…", "center": "CMR Bayamon" },
  "destination": { "clinicId": "5f98…", "center": "CMR Caguas" },
  "patient": null,
  "items": [ { "product": "BPC-157 (vial 10 mg / 5 mL · 2 mg/mL)", "quantity": 13 } ],
  "sessions": 0, "reason": null,
  "requestedBy": { "staffId": "3996…", "name": "Susbel Pérez" } }
```

**Ya en producción (cmr-be #818, 02-dic ~22:15 UTC):** el modelo de recepción; ver la sección «Pantalla de
recepción (cmr-be #818)» al final. Lo que sigue era el anuncio previo. Lo que cambia:
- el stock se resta del origen **al aceptar**;
- por línea habrá cantidad recibida, rechazada (con motivo) y faltante;
- un estado «bajo observación» con nota y una acción para resolverlo.

Spec: `cmr-be/docs/specs/recepcion-de-inventario-al-aceptar.md` (rama `feat/inventory-reception-on-acceptance`).
No construyan la pantalla de recepción detallada hasta recibir esa forma; Aceptar / Rechazar de hoy funcionan.

## FE: inventario en la bandeja (2-dic-2026)

- La bandeja también se abre con `inventory.receive`. Cada fila solo deja responder con el permiso de su tipo en el
  centro destino (`lib/transfers/incoming.ts`, `permissionFor`).
- Las filas de inventario muestran «producto × cantidad». **Recibir** abre la pantalla de siempre,
  `/inventory/transfers/:id`, con cantidades por línea. **Rechazar** pide motivo y se manda a `/reject` en el centro destino.
- Origen: en `/inventory/transfers/:id` hay un botón «Cancelar el envío» (motivo obligatorio). Sale si la transferencia
  está pendiente, es entre centros distintos y se tiene `inventory.transfer` en el centro origen.
- Menú: `lib/nav/manifest.ts` tiene la clave `incoming-transfers-stock` en Inventario, con la misma ruta. El BE crea la
  fila con permiso `inventory.receive` y labelKey `nav.incomingTransfersStock`.
- La pantalla de recepción detallada (bajo observación, rechazo por línea) espera la forma real del BE.

## Pantalla de recepción (cmr-be #818, en producción desde el 02-dic ~22:15 UTC)

Regla del dueño (02-dic): «pueden aceptarse total, parcial y bajo observación porque no se recibió completa y
incluso puedo rechazar algún producto y dejar rastro de todo» y «es justo en ese momento que se añade
inventario en el destino y resta del origen». Spec: `cmr-be/docs/specs/recepcion-de-inventario-al-aceptar.md`.

**Qué cambió en el stock.** Crear una transferencia ya no mueve nada: queda **reservada** en el origen.
Al aceptar, solo lo recibido sale del origen y entra al destino. Las 2 pendientes de hoy (Bayamón → Caguas)
traen `stockLeftAtCreation: true` y conservan la lógica anterior: ya restaron al crear y no se restan dos veces.

### Respuesta REAL v2 (`GET /api/v2/inventory/transfers/:id`, 02-dic, af08… Bayamón → Caguas)

```json
{ "transfer": { "id": "af08…", "status": "pendiente", "stockLeftAtCreation": true, "requiresReceipt": true,
    "reason": "trasnferencia de productos", "receivedBy": null, "receivedAt": null,
    "observationNote": null, "observationResolvedBy": null, "observationResolvedAt": null,
    "observationResolutionNote": null, "originName": "CMR Bayamon", "destinationName": "CMR Caguas", "…": "…" },
  "items": [ { "id": "271d…", "productId": "a21e…", "productoNombre": "ARTHRITINE PLUS 300  CAPSULES",
    "lotId": null, "quantity": "48", "receivedQuantity": null, "rejectedQuantity": null,
    "missingQuantity": null, "lineReason": null, "lateReceivedQuantity": null, "lostQuantity": null,
    "resolutionReason": null } ] }
```
Las cantidades llegan como **string** (numeric): usar `Number()`. `productoNombre` sigue en español (ya era así).

**Estados** (`status`): `pendiente` | `recibida` | `recibida_parcial` | `rechazada` | `cancelada` |
**`en_observacion`** (nuevo: aceptada con faltante; el faltante sigue reservado en el origen).

### Aceptar — `POST /api/v2/inventory/transfers/:id/receive` (destino, `inventory.receive` allí; X-Tenant-ID = destino)

```json
{ "items": [ { "itemId": "…", "receivedQuantity": 7, "rejectedQuantity": 3, "reason": "llegaron rotos" },
             { "itemId": "…", "receivedQuantity": 2 } ],
  "observationNote": "faltan 2 cajas de la línea 2" }
```
- Por línea: `receivedQuantity + rejectedQuantity ≤ quantity`. Lo que falta es **faltante**.
- `reason` por línea es **obligatorio** si `rejectedQuantity > 0` (400 `TRANSFER_REASON_REQUIRED`).
- `observationNote` es **obligatoria** si hay faltante (400 `TRANSFER_OBSERVATION_NOTE_REQUIRED`).
- Sin `items` = todo recibido. Una línea que no se manda cuenta como 0 recibido (todo faltante).
- Línea desconocida, repetida, negativa o que se pasa → 400 `TRANSFER_LINE_INVALID`.
- Resultado: `recibida` | `recibida_parcial` | `rechazada` (nada recibido) | `en_observacion` (hay faltante).
- Otra respuesta ya ganó → 409 `TRANSFER_NOT_PENDING`.
- **Dejar de mandar `politicaRemanente`.** Hoy la pantalla lo manda siempre; si llega, el remanente no queda
  faltante (`devolver_origen` = rechazado, `merma` = baja en el origen). Es el contrato anterior, solo por
  compatibilidad. La pantalla nueva usa rechazado + faltante.
- `actorId` del cuerpo se ignora: queda quien llama.

### Resolver la observación — `POST /api/v2/inventory/transfers/:id/resolve` (nuevo; destino, `inventory.receive`)

```json
{ "items": [ { "itemId": "…", "lateReceivedQuantity": 1, "lostQuantity": 1, "reason": "se rompió" } ],
  "resolutionNote": "una caja apareció, otra rota" }
```
- Solo líneas con `missingQuantity > 0`; `lateReceivedQuantity + lostQuantity ≤ missingQuantity`.
- Lo que llegó después se mueve en ese momento; lo perdido se da de baja en el **origen** (merma; `reason`
  obligatorio); el resto se **libera** (las líneas que no se mandan se liberan enteras).
- `resolutionNote` obligatoria. Resultado `recibida` | `recibida_parcial` | `rechazada` (nada recibido nunca).
- No está en observación → 400 `TRANSFER_NOT_UNDER_OBSERVATION`; resuelta por otro → 409 con el mismo código.

### Rechazar todo / cancelar
Sin cambio de contrato (`/reject { reason }` destino, `/cancel { reason }` origen). En las nuevas no se mueve
stock: solo se libera la reserva. Rechazar deja cada línea con `rejectedQuantity = quantity` y el motivo.

### Bandeja `GET /api/v2/transfers/incoming`
Cada fila trae ahora **`status`** (real, 02-dic: `{"kind":"inventory","id":"af08…","status":"pendiente",…}`).
Las de inventario `en_observacion` también salen: botón **Resolver** (no Aceptar/Rechazar). Las de pacientes y
paquetes siempre `pendiente`. `GET /inventory/transfers/pending` sigue con solo `pendiente`.

### Pantalla de recepción (`/inventory/transfers/:id`)
- Por línea: enviado, **Recibido**, **Rechazado** y **Motivo** (obligatorio si rechazado), y el **Faltante**
  calculado en vivo (enviado − recibido − rechazado).
- Si algún faltante > 0, pedir la **nota de observación** antes de enviar. Avisar que el faltante queda
  reservado en el origen hasta resolverlo.
- Quitar el selector de «política de remanente».
- Con `status: en_observacion`: mostrar la nota, y por línea con faltante: **Llegó después**, **Perdido**,
  **Motivo** (si perdido) y «se libera» lo que queda; nota de resolución obligatoria.
- Rastro (historial/detalle): por línea recibido, rechazado, faltante, `lineReason`, llegó después, perdido,
  `resolutionReason`; en la cabecera `receivedBy/receivedAt`, `observationNote`,
  `observationResolvedBy/At`, `observationResolutionNote`.
- `lib/api/transferencias.ts`: añadir `en_observacion` a los estados y los campos nuevos al tipo del ítem.

### Existencias, conteo y báscula
- `GET /api/v2/inventory/stock/detail`: `reserved` ya trae lo que las transferencias abiertas tienen en su
  origen; `disponible` lo descuenta. Real, Bayamón 02-dic: 137 líneas, `reserved` 0 (las 2 pendientes son de la
  lógica anterior y ya restaron). Ojo: `comprometido` y `dañado` salen sin traducir (previo).
- **Conteo físico** (`/physical-count`): compara contra **libro − en camino**; la respuesta trae `reserved`
  (v2) además de `sistema`. Si `reserved > 0`, preguntar «¿lo que está en camino ya salió del estante?» antes de
  confirmar. Regla supuesta (pendiente de confirmar con el dueño): crear la transferencia = despacharla.
- **Báscula** (stock en vivo): cada producto trae `reservedUnits` junto a `bookUnits`; el estante debería
  tener `bookUnits − reservedUnits`.

**Verificado contra producción (lectura, 02-dic):** detalle, bandeja y existencias de arriba, copiados de la
respuesta real. **No verificado con una llamada real (no se escribe en producción):** los cuerpos de
`receive`/`resolve` con los campos nuevos y las respuestas del conteo y la báscula. Los nombres salen del
código y del traductor v2 (`reason` → `motivo` también dentro de `items`).


## FE: pantalla de recepción (cmr-be #818, 2-dic-2026)

- `/inventory/transfers/:id` está rehecha sobre el kit (sale de `legacy-card-files`). La lógica pura vive en
  `lib/inventario/transfer-reception.ts`, con sus pruebas.
  - **Recibir**: por línea se ponen Recibido, Rechazado y Motivo, y el Faltante se calcula en vivo. Si algo falta se
    pide la nota de observación. Antes de enviar hay una confirmación que dice cómo quedará la transferencia.
    «Rechazar todo» pide motivo. Ya no se manda `politicaRemanente`.
  - **Resolver** (`en_observacion`): por línea que faltó se ponen Llegó después, Perdido (con motivo) y Se libera; la
    nota de resolución es obligatoria.
  - **Rastro**: toda transferencia que ya no está pendiente lo muestra, por línea y en la cabecera.
  - Las llamadas van al centro destino (`X-Tenant-ID`).
- En la bandeja, una fila `en_observacion` muestra el estado y el botón «Resolver», que abre la pantalla.
- En la lista, el filtro de estados incluye `en_observacion` y los estados usan `StatusBadge`.
- Sin verificar con una llamada real: los cuerpos de `receive` y `resolve`. Se revisan en el primer uso.
