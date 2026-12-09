# Handoff FE: pasar un paciente a otro centro, desde su ficha

BE: `cmr-be/docs/specs/pasar-paciente-a-otro-centro.md`.

## Qué pidió el dueño (02-dic-2026)

> «que sea súper fácil desde la ficha de pacientes, que cualquiera que tenga acceso a ese módulo lo
> pueda hacer sin que me llamen»

El caso que lo originó: dos pacientes de Bayamón con Plaquex pendiente que se mudan a Caguas.

## Pantalla

En la ficha del paciente (el hub), una acción **«Pasar a otro centro»**.

- Se muestra solo si el usuario tiene el permiso `patients.center.transfer`.
  - Nace concedido a todos los roles que leen pacientes: recepción, citas, clínico, enfermería,
    facturación, gerente y admin.
  - Se comprueba igual que cualquier acción por permiso, nunca por nombre de rol.

### Paso 1: elegir el centro destino

Cualquier otro centro activo, aunque el usuario no trabaje allí. El destino lo da
`GET /api/v1/inventario/transferencias/destinos`, que ya existe; aquí se usan sus `clinicId` y
`nombre`. Si ese endpoint pide un permiso que la persona no tiene, se usa la lista de centros activos
que ya tenga el FE.

### Paso 2: la simulación

Al elegir el centro, se llama a la simulación, que no escribe nada:

`POST /api/v2/patients/:id/transfer-to-center/simulate` (en v1: `/api/v1/pacientes/:id/pasar-a-centro/simular`)

Cuerpo: `{ "centerId": "<uuid>" }`

Respuesta (`data`):

```jsonc
{
  "patient": { "id": "…", "name": "RAMIREZ RODRIGUEZ SANTOS", "record": "103058", "clinicId": "…" },
  "destination": { "clinicId": "…", "name": "CMR Caguas" },
  "chart": { "action": "create", "id": null, "record": "103058" },   // o "use" con el id de su ficha allí
  "packages": [{ "id": "…", "product": "Plaquex 50mg/ml 10Pack", "pending": 3 }],
  "sessions": 3,
  "futureBookings": 0,
  "conflict": null      // o { "code": "PATIENT_RECORD_HELD_IN_CENTER" | "PATIENT_DUPLICATE_CHARTS_IN_CENTER", "charts": [{ id, name, record }] }
}
```

Qué mostrar:

- **La ficha en el destino.**
  - Con `chart.action = "use"`: «Ya tiene ficha en CMR Caguas (récord X): se usa esa».
  - Con `"create"`: «Se crea su ficha en CMR Caguas con el récord X».
- **Los paquetes y sesiones que pasan.** Si no hay ninguno: «No tiene tratamientos pendientes; solo se
  crea o usa su ficha allí».
- **Citas futuras.** Si `futureBookings > 0`: «Tiene N citas futuras en el centro de origen: no se
  mueven; cancélalas o reagéndalas».
- **Conflicto.** Si `conflict` no es nulo, el botón **Confirmar** se deshabilita y se explica:
  - `PATIENT_RECORD_HELD_IN_CENTER`: «En CMR Caguas ese récord es de otra persona (nombre)». Hay que
    revisarlo.
  - `PATIENT_DUPLICATE_CHARTS_IN_CENTER`: «Tiene N fichas en CMR Caguas: fusiónalas primero». Enlazar a
    la fusión que ya existe (`lib/api/patient-merge.ts`).

### Paso 3: el motivo (opcional) y Confirmar

`POST /api/v2/patients/:id/transfer-to-center` (en v1: `/api/v1/pacientes/:id/pasar-a-centro`)

Cuerpo: `{ "centerId": "<uuid>", "reason": "opcional" }`. En v1 el campo es `motivo`.

Respuesta: `{ "chart": { "id", "record", "created" }, "transferencias": [...] }`.

Al terminar:

- toast «Paciente pasado a CMR Caguas (récord X)»;
- enlace para abrir la ficha nueva (`chart.id`).

Errores:

- 409 con el mismo `code` que el conflicto (por si cambió entre la simulación y la confirmación);
- 403 si no tiene el permiso en el centro del paciente;
- 400 `PATIENT_SAME_CENTER` o `PATIENT_CENTER_NOT_ACTIVE`.

### Historial de traslados (en la ficha)

`GET /api/v2/patients/:id/center-transfers` (en v1: `/api/v1/pacientes/:id/traslados-de-centro`)

Cada salto, del más antiguo al más reciente, siguiendo todas las fichas de la persona: Bayamón →
Caguas → Bayamón…

```jsonc
[{
  "id": "…", "at": "2026-12-02T15:10:00Z",
  "from": { "clinicId": "…", "center": "CMR Bayamón", "patientId": "…", "record": "103058" },
  "to":   { "clinicId": "…", "center": "CMR Caguas",  "patientId": "…", "record": "103058" },
  "chartCreated": true, "sessions": 3, "reason": "Paciente pasado a CMR Caguas",
  "packages": [{ "treatmentTransferId", "sourcePackageId", "destinationPackageId", "productId", "sessions" }],
  "actor": { "staffId": "…", "name": "…" }
}]
```

Mostrarlo como una línea de tiempo pequeña en la ficha, solo si hay saltos. Cada salto enlaza a la
ficha del otro centro.

**Volver al centro de origen** es la misma acción: la simulación dirá `chart.action = "use"` con la
ficha original. No se crea ningún duplicado.

## Verificación pedida

Antes de dar por hecho, probar en producción con la sesión de un usuario de recepción de Bayamón:

1. abrir la ficha de un paciente;
2. «Pasar a otro centro» → CMR Caguas;
3. la simulación se ve correcta;
4. **sin confirmar** con pacientes reales, salvo el caso del dueño.

Copiar los nombres de campo de la respuesta REAL, no de este documento: en v2 hay un traductor en medio.

## Cambio del 02-dic-2026: una sola puerta, la pestaña «Transferir tratamiento»

El dueño rechazó la acción en el menú ⋮ («para algo construimos esto»). Quedó así (cmr-fe 185540af):

- No hay ítem en el menú ni diálogo aparte. Todo pasa en `components/clientes/ficha-transferir-tratamiento.tsx`.
- La pestaña se ve con `invoice.transfer` **o** `patients.center.transfer`. Con solo el segundo, el destino es
  siempre el mismo paciente (no hay buscador); transferir a otra persona sigue pidiendo `invoice.transfer`.
- Mismo paciente + otro centro + **todos** los paquetes marcados con todas sus sesiones = traslado de centro:
  `simulate` primero (vista previa `components/clientes/center-transfer-preview.tsx`), luego
  `POST /patients/:id/transfer-to-center` con el motivo (obligatorio en la pestaña).
- Si se mueve solo una parte, sigue la transferencia por paquete de siempre, con un aviso. Cuando el BE acepte
  `items[] {packageId, sessions?}` en move y simulate, el parcial pasa también por el traslado.
- Los saltos (`center-transfers`) se listan en la misma pestaña, encima del historial de transferencias.
- Verificado en pantalla con la ficha de Caguas de Santos (103058), sin confirmar.

## Actualización (02-dic-2026, BE #809 en producción)

- **Dónde va:** en la pestaña «Transferir tratamiento» de la ficha, no en el menú ⋮. El dueño rechazó
  el menú. Es el mismo paciente pasando a otro centro, con el permiso `patients.center.transfer`.
- **Total o parcial:** `items?: [{ packageId, sessions? }]` se acepta igual en la simulación y en la
  confirmación.
  - Sin `items`: total.
  - Cada paquete lleva un campo de sesiones editable, de 1 a `pending`, que por defecto vale `pending`.
- **Simulación:** cada paquete trae `pending` y `sessions`, y `product` sale del catálogo.
- **Errores reales:**

  | Caso | Respuesta |
  |---|---|
  | `items: []` | 400 `VALIDATION_ERROR` (no se envía: deshabilitar el botón) |
  | Más sesiones que las pendientes | 400 `PATIENT_MOVE_ITEM_INVALID` (`packageId`, `available`) |
  | Ya hay ficha en el destino y no queda nada por pasar | 400 `PATIENT_MOVE_NOTHING` (`chartId`) |

- **Conflicto:** `{ code, count, charts }`. `charts` llega vacío si el usuario no puede leer los
  pacientes del centro destino.
- **Volver al centro de origen** usa la ficha original (`chart.action = "use"`). Comprobado con Santos:
  de Caguas de vuelta a Bayamón, la simulación devuelve la ficha 90b493bd.

## Movimiento parcial (cmr-be #809, 2-dic-2026)

La pestaña ya no desvía el movimiento parcial a la transferencia por paquete. Mismo paciente + otro centro
siempre va por `POST /patients/:id/transfer-to-center` (y su `simulate`):

- Todos los paquetes marcados con todas sus sesiones → sin `items` (movimiento TOTAL).
- Si no → `items: [{packageId, sessions}]` con los marcados (`lib/patients/center-transfer.ts`, `centerMoveItems`).
- Nada marcado → nunca se manda `items: []` (el BE responde 400): «Tratamientos» sale como faltante.
- La vista previa muestra «n de m sesiones pendientes» por paquete cuando no pasa entero.
- Errores: `patients.centerTransfer.itemInvalid` (con `available`) marca la fila; `PATIENT_MOVE_NOTHING` tiene su texto.
