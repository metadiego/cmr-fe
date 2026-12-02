# Handoff FE — agendar a una paciente que pertenece a otro centro (mover o fusionar, luego agendar)

Fecha: 27-nov-2026. BE: rama `feat/patient-from-another-center` de `cmr-be`
(`docs/specs/patient-from-another-center-on-booking.md`, plan en `docs/plans/`). El BE se despliega
antes: sin él, `patientTransfer` llega a un BE que lo rechaza (400, `forbidNonWhitelisted`).

## El problema

Caguas, 27-nov: «Nueva cita» ofreció a PEREZ DE, OLALDE FABIOLA, cuyo expediente está en Bayamón, y
siete guardados devolvieron `404 ENTITY_NOT_FOUND`. Ahora el BE contesta un 409 estructurado, y el
FE pregunta; al confirmar, el mismo POST mueve (o fusiona) a la paciente y agenda, en un solo guardado.

## Contrato (tal como está construido)

### 1. Primer guardado: 409 `PATIENT_IN_OTHER_CENTER`

`POST /api/v2/appointments` (lo que ya hace `crearCitaAgenda`, `lib/api/citas.ts` ~265) con un
`patientId` cuyo expediente vive en otro centro que el de la cita. Solo si la persona puede LEER a la
paciente en su centro (`patients.read` allí, y el centro de origen debe estar activo para ella o
tener ella `centers.combined` allí: es la regla `readScope`); si no, sigue el 404 de siempre. Cuerpo (`error`):

```jsonc
{ "code": "PATIENT_IN_OTHER_CENTER", "labelKey": "appointments.patientInOtherCenter", "message": "…",
  "patient":     { "id", "name", "record", "centerId", "centerName" },
  "destination": { "centerId", "centerName" },
  "matches": [ { "id", "name", "record", "birthDate", "phone",
                 "strength": "strong" | "name",              // strong = además coincide teléfono, nacimiento o documento
                 "merge": { "moves", "blocking", "pastReports" } | null } ],  // null si no puede fusionar
  "pendingTherapies":         [ { "packageId", "productName", "pending" } ],
  "liveAppointmentsInOrigin": [ { "id", "date", "time", "status", "typeName" } ],
  "canConfirm": { "move": boolean, "merge": boolean } }
```

- `matches`: hasta 5, las `strong` primero. Vacío → solo se ofrece mover. El BE nunca decide que es la
  misma persona: lo decide la persona viendo los dos expedientes.
- `merge.pastReports` = `{ sharedDays, sharedMonths, sharedYears, firstDuplicate, firstTarget,
  changesPastPatientCounts, … }`, la misma forma que usa `patient-merge-dialog.tsx`
  (`plan.pastReports`, `changesPastPatientCounts`, `sharedMonths`).
- `matches` son pacientes del centro DESTINO: el BE solo los busca si la persona tiene `patients.read`
  en el destino. Si no lo tiene, `matches: []` y `canConfirm.merge: false` (solo se ofrece mover).
- `canConfirm.move` = tiene `patients.transfer` en el centro destino; `canConfirm.merge` = tiene
  `patients.merge` en el centro de LOS DOS expedientes (y `patients.read` en el destino). Con `false` el 409 llega igual: el diálogo
  explica en vez de fallar (un intento de confirmar sin permiso da 403 `PATIENT_TRANSFER_NOT_ALLOWED`).

### 2. Reintento: el MISMO POST más `patientTransfer`

El mismo cuerpo del guardado, sin cambiar nada, más:

```jsonc
{ ...payloadDeLaCita,
  "patientTransfer": { "mode": "move" } }
// o
{ ...payloadDeLaCita,
  "patientTransfer": { "mode": "merge", "intoPatientId": "<matches[i].id>", "acceptPastReportImpact": true } }
```

- `mode`: `move` | `merge`. `intoPatientId` (UUID) es obligatorio con `merge` y prohibido con `move`.
  `acceptPastReportImpact` solo con `merge`; mándalo (`true`) únicamente si `merge.pastReports.
  changesPastPatientCounts` es true y la persona lo aceptó. Campos de más → 400
  (`PATIENT_TRANSFER_INVALID_TARGET` o validación).
- La cita se agenda para la paciente movida o, en el merge, para la superviviente (`intoPatientId`, el
  expediente del centro destino). Usa `result.patientId` / `data.patientId` de la respuesta para
  reseleccionar a la paciente.
- **Fusión = el merge de hoy**: puede responder 428 `ACTION_REQUIRES_CONFIRMATION` (`action:
  "patient.merge"`), que pasa por el manejador genérico (`lib/api/confirm-action.ts`: `readConfirmation`
  → `askConfirmation` → repite con `X-Confirm-Action: patient.merge`); y 409
  `PATIENT_MERGE_CHANGES_PAST_REPORTS` si falta `acceptPastReportImpact` (mismo flujo que ya conoce
  `patient-merge-dialog.tsx`). El 428 ya lo atiende el escudo de `lib/api/client.ts:138-170`: no hay nada nuevo que escribir.
- En ambos caminos, al confirmar el BE cancela las citas vivas de la paciente en su centro de origen
  (motivo «paciente trasladada a <centro>») y mueve sus terapias pendientes (paquetes activos con
  sesiones por recibir, modo virtual; sin inventario).

### 3. Respuestas

| Caso | Respuesta | Qué hace el FE |
|---|---|---|
| Todo bien | 201 con la cita; `meta.advertencias` incluye `PATIENT_TRANSFERRED` | Mostrar el aviso (abajo) y seguir el flujo normal de «cita creada» |
| Cancelaciones fallaron después de mover | 201 + advertencia `PATIENT_TRANSFER_CANCELLATIONS_FAILED` | Aviso: citas de origen que NO se cancelaron (abajo) |
| Hueco ocupado (preflight, ANTES de mover) | 400 con `error.code = "VALIDATION_ERROR"` y `labelKey = "citas.conflicto_horario"`, SIN `conflictos` (`CITA_CONFLICTO_HORARIO` no está registrado en `ErrorCodes`; es igual que el create del mismo centro de hoy) | Detectarlo por `labelKey` y pedir el detalle a `validar` como ya hace `cita-modal.tsx` (~línea 314, `setWarn`); nada se movió |
| Cita de origen no cancelable (preflight) | 409 `PATIENT_TRANSFER_ORIGIN_APPOINTMENT_LOCKED` | Mostrar el mensaje; nada se movió |
| Ya se movió, la cita falló | 409 `PATIENT_MOVED_BOOKING_FAILED` | Ver abajo |
| Sin permiso | 403 `PATIENT_TRANSFER_NOT_ALLOWED` | Mensaje; no debería pasar si se respeta `canConfirm` |
| Destino inválido | 400 `PATIENT_TRANSFER_INVALID_TARGET` | Mostrar el mensaje |
| Ya está en el centro de la cita (alguien la movió entre el 409 y el reintento) | NO es error: la cita se agenda. Lo normal es un 201 SIN advertencia `PATIENT_TRANSFERRED` (el BE ve que ya está aquí y hace el guardado de siempre). Solo en una carrera muy estrecha (la movieron en el mismo instante del reintento) llega `PATIENT_TRANSFERRED` con ceros | Sin advertencia: flujo normal de «cita creada». Con la advertencia y `packagesTransferred` y `appointmentsCancelled.length` en 0, suavizar u ocultar «Paciente trasladada…» |
| La movieron a un TERCER centro entre el 409 y el reintento | 409 `PATIENT_IN_OTHER_CENTER` nuevo, con el preview actual (otro `patient.centerId`, otras citas y terapias) | Volver a abrir el diálogo con el nuevo cuerpo; nada se movió |
| Fusión bloqueada | 409 `PATIENT_MERGE_CONFLICT` (`blocking`); `PATIENT_MERGE_SAME` es 400 y aquí no se alcanza (antes responde `PATIENT_TRANSFER_INVALID_TARGET`) | Mostrar `blocking` como hoy en el merge |

Las reservas del mismo centro no cambian en nada: nunca ven el 409 ni piden `patients.read`.

**Advertencia `PATIENT_TRANSFERRED`** (`meta.advertencias[]`, `labelKey: appointments.patientTransferred`):
`{ mode, patientId, packagesTransferred, appointmentsCancelled: string[], recordAfter, cancellationFailures }`.
Texto sugerido: «Paciente trasladada a <centro>. Terapias movidas: N. Citas canceladas en <origen>: M.»

**Advertencia `PATIENT_TRANSFER_CANCELLATIONS_FAILED`** (`labelKey:
appointments.patientTransferCancellationsFailed`): `{ failures: [{ appointmentId, code, message }] }`.
La paciente ya está movida y agendada, pero esas citas del origen siguen vivas: avisar con una lista
(«Estas citas en <origen> no se pudieron cancelar: cancélalas a mano») y no bloquear.

**409 `PATIENT_MOVED_BOOKING_FAILED`** (`labelKey: appointments.patientMovedBookingFailed`):
`{ transfer: TransferResult, cause: { code, message } }`. Mostrar «Paciente trasladada; la cita no se
creó: <cause.message>», dejar el modal ABIERTO con `transfer.patientId` ya seleccionada como paciente
(es ahora del centro de la cita) y SIN `patientTransfer`: reintentar es un guardado normal. No volver
a mandar `patientTransfer`.

### 4. Mover sin agendar (opcional)

`POST /api/v2/appointments/patients/:id/move-to-center` con `{ centerId, mode?, intoPatientId?,
acceptPastReportImpact? }`. Permisos: el ensayo y el `move` piden `patients.transfer` **en
`centerId`** (sin él → 403 `PATIENT_TRANSFER_NOT_ALLOWED`); un `merge` por esta puerta pide además de
`patients.merge` en los dos centros tener `patients.transfer` (la puerta lo exige), mientras que el
`merge` desde la cita NO pide `patients.transfer`. Sin `mode` es un ensayo y devuelve el
mismo payload del 409 (`TransferPreview`; `matches` vacío si la persona no puede leer pacientes en
`centerId`) o `{ alreadyThere: true }`; con `mode` aplica y devuelve `TransferResult`. Ojo: las respuestas 200 de este endpoint pasan por el traductor de `/api/v2`, así que ahí `record` llega como `medicalRecordNumber` (`patient.medicalRecordNumber`, `matches[].medicalRecordNumber`); el cuerpo del 409 de la cita NO se traduce y conserva `record`. No hace falta para esta pantalla; sirve para una acción futura en la ficha.

## Qué hace el FE

Pantalla viva: `components/agenda/cita-modal.tsx`, función `save` → `crearCitaAgenda`.

1. En `save`, capturar el 409 `PATIENT_IN_OTHER_CENTER` (el `ApiError` conserva `code` y el cuerpo;
   `ApiError` expone el cuerpo completo del error como `data`, `lib/api/types.ts:84-102`) y abrir el diálogo nuevo
   (`components/agenda/patient-other-center-dialog.tsx`, sugerido). Mantener el `payload` en el estado.
2. Al confirmar, llamar de nuevo a `crearCitaAgenda({ ...payload, patientTransfer }, centroId)` con el
   mismo `centroId`/`X-Tenant-ID`. Ampliar `CreateCitaPayload` con `patientTransfer?`.
3. Tras éxito con `mode: "merge"`, usar `patientId` de la advertencia `PATIENT_TRANSFERRED` como
   paciente seleccionado; si no llega la advertencia (ya estaba en el centro), usar `cita.pacienteId`
   de la respuesta.
4. Reutilizar de `components/clientes/patient-merge-dialog.tsx` lo que encaje: la ficha
   lado a lado de los dos expedientes, el bloque de `pastReports` (`changesPastReportsWarning`,
   `acceptPastReportImpact`). El 428 `patient.merge` NO se maneja aquí: ya lo atiende el manejador
   genérico de `lib/api/confirm-action.ts` para cualquier `apiFetch`.
5. `components/citas/patient-picker-with-create.tsx`: mostrar el centro de cada resultado (el nombre
   del centro, p. ej. «CMR Bayamón»), con la misma fuente de datos de la columna «Centro» de Pacientes
   (`lib/pacientes/center-scope.ts`). Así la persona sabe de antemano que es de otro centro.
   Para eso el selector debe buscar en los centros que la persona puede leer (`centerIds`).

## Maqueta (texto)

Sin coincidencia en el destino → mover:

```
┌ Esta paciente es de otro centro ─────────────────────────────┐
│ PEREZ DE, OLALDE FABIOLA · récord 1234 · CMR Bayamón          │
│ Vas a agendarla en CMR Caguas.                                │
│                                                               │
│ Se mueven con ella (terapias pendientes):                     │
│   • Paquete Láser — 4 sesiones por recibir                    │
│ Se cancelarán en CMR Bayamón:                                 │
│   • 02-dic 10:00 · Seguimiento · programada                   │
│ [x] Entiendo que se cancelarán                                │
│                                                               │
│                    [Cancelar]  [Trasladar a CMR Caguas]       │
└───────────────────────────────────────────────────────────────┘
```

(Sin terapias ni citas vivas, esas dos listas y la casilla no se muestran. Sin `canConfirm.move`, el
botón va deshabilitado con «necesitas permiso para trasladar pacientes».)

Con coincidencia(s) → fusionar o mover:

```
┌ Esta paciente es de otro centro ─────────────────────────────┐
│ Origen: PEREZ DE, OLALDE FABIOLA · 1234 · nac 12-03-1980 ·    │
│         787-555-0101 · CMR Bayamón                            │
│ ¿Es la misma persona que en CMR Caguas?                       │
│ ┌ PEREZ DE OLALDE, FABIOLA · 5678 · nac 12-03-1980 ·  ┐ coincidencia fuerte
│ │ 787-555-0101                       [Fusionar con este]│
│ └───────────────────────────────────────────────────────┘
│ (Fusionar deshabilitado: «necesitas permiso de fusión en los dos centros»
│  cuando canConfirm.merge = false)                             │
│ Al fusionar, el cambio afecta reportes pasados (meses: 2026-09)│
│ [x] Acepto el impacto en reportes pasados   (solo si aplica)  │
│                                                               │
│ Terapias que se mueven · Citas que se cancelarán (como arriba)│
│ [x] Entiendo que se cancelarán                                │
│                                                               │
│ [Cancelar]            [No es la misma persona: trasladar]     │
└───────────────────────────────────────────────────────────────┘
```

Fusionar abre además la confirmación `patient.merge` del manejador genérico (428).

## i18n

Etiquetas del BE (llegan en `labelKey`; la UI también necesita sus textos):
`appointments.patientInOtherCenter`, `appointments.patientTransferred`,
`appointments.patientMovedBookingFailed`, `appointments.patientTransferCancellationsFailed`,
`patients.transfer.notAllowed`, `patients.transfer.invalidTarget`,
`patients.transfer.originAppointmentLocked`, `patientMerge.changesPastReports`,
`patientMerge.conflict`, `patientMerge.same`, `citas.conflicto_horario` (ya existe).
Textos propios del diálogo (nuevos, ES/EN): título, «Fusionar con este», «No es la misma persona:
trasladar», «Trasladar a {center}», «Se mueven con ella», «Se cancelarán en {center}», «Entiendo que se
cancelarán», «necesitas permiso de fusión en los dos centros», «necesitas permiso para trasladar
pacientes», «Paciente trasladada; la cita no se creó: {cause}», fuerza `strong`/`name`.

## Fuera de alcance

- La importación del legacy en la Mac de la clínica; otros caminos que crean visitas (sesiones del
  frontdesk, el puente de agenda).
- Historial (citas, facturas, pagos pasados) no cambia de centro.

## Después del despliegue

`patients.transfer` y `patients.merge` hay que concederlos a `frontdesk` en producción (to-do en
`todo/README.md`). Quien no los tenga ve el diálogo con los botones deshabilitados.
