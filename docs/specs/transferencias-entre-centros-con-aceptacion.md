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
