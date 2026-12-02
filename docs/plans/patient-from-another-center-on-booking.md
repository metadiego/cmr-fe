# Plan FE — agendar a una paciente de otro centro (mover o fusionar, luego agendar)

Spec: `docs/specs/patient-from-another-center-on-booking-handoff-fe.md` (contrato del BE, cmr-be#803).

## Piezas

| Archivo | Qué |
|---|---|
| `lib/agenda/patient-transfer.ts` (+ `.test.ts`) | Lógica pura: leer el 409 `PATIENT_IN_OTHER_CENTER` como `TransferPreview` (defensivo: arrays ausentes → `[]`), por qué no se puede fusionar con una coincidencia, `missing`/bloqueo del diálogo, armar `patientTransfer`, clasificar el error del reintento, leer `PATIENT_MOVED_BOOKING_FAILED` y `PATIENT_MERGE_CONFLICT`, reescribir las advertencias `PATIENT_TRANSFERRED` / `PATIENT_TRANSFER_CANCELLATIONS_FAILED` a textos con parámetros, detectar el choque de horario (`labelKey citas.conflicto_horario`). |
| `lib/api/citas.ts` | `CreateCitaPayload` gana `patientTransfer?` (a mano hasta que `gen:api` vea el BE nuevo). |
| `components/agenda/use-book-across-centers.tsx` | La pieza ÚNICA que usan las tres puertas que crean cita. `create(payload, centerId)` = `crearCitaAgenda`; ante el 409 abre el diálogo y espera la decisión; al confirmar repite el MISMO payload + `patientTransfer` con el mismo centro. Devuelve `{ cita, advertencias }` como `crearCitaAgenda`. Expone `dialog` (el caller lo pinta) y avisa `onPatientChanged(id, paciente)` cuando la paciente seleccionada cambia (fusión o traslado sin cita). |
| `components/agenda/patient-other-center-dialog.tsx` | El diálogo (FormDialog): paciente de origen, coincidencias (fuertes primero, `StatusBadge`), «Fusionar con este», reportes pasados, bloqueos, terapias que se mueven, citas que se cancelarán + casilla, botón de traslado. Enter no confirma (acción irreversible): solo el botón. |
| `components/clientes/patient-merge-notices.tsx` | Extraído de `patient-merge-dialog.tsx` (bloqueos + aviso de reportes pasados con su casilla), usado por los dos diálogos. |
| `lib/pacientes/center-scope.ts`, `components/citas/paciente-select.tsx`, `patient-picker-with-create.tsx` | `patientCenterName` (nuevo, con test) es la única regla del nombre del centro de una fila, usada por la columna «Centro» de Pacientes y por el selector. Cada resultado muestra su centro cuando la persona lee más de un centro (`useClinicFilter("pacientes.read")`). `acrossCenters` busca en todos los centros donde la persona lee pacientes (parámetro `centerIds` que ya existe); lo usa «Nueva cita». |
| Callers | `components/agenda/cita-modal.tsx`, `components/tablero/nueva-cita-modal.tsx`, `components/citas/next-appointment-cell.tsx`: cambian `crearCitaAgenda` por el hook y pintan `dialog`. |

## Cada respuesta (§3 del handoff)

- **201 con `PATIENT_TRANSFERRED`**: se reescribe a «Paciente trasladada a {center}. Terapias movidas: N. Citas canceladas en {origin}: M.»; con N y M en 0 se suaviza a «Paciente trasladada a {center}.». Sigue el flujo normal de cada pantalla (diálogo de resultado / toasts).
- **201 sin advertencia** (ya estaba en el centro): flujo normal.
- **`PATIENT_TRANSFER_CANCELLATIONS_FAILED`**: aviso no bloqueante con la lista (fecha/hora/tipo de la vista previa; si no está, el mensaje del BE).
- **Fusión con éxito**: la paciente seleccionada pasa a `patientId` de la advertencia (o `cita.patientId`).
- **409 `PATIENT_MOVED_BOOKING_FAILED`**: se cierra el diálogo, el caller recibe un error con «Paciente trasladada; la cita no se creó: {cause}» (toast), el modal de la cita queda ABIERTO y se reselecciona `transfer.patientId`; el siguiente guardado es normal (sin `patientTransfer`, porque ya está en el centro).
- **409 `PATIENT_IN_OTHER_CENTER` en el reintento**: el diálogo se reabre con el cuerpo nuevo (las elecciones se reinician).
- **`PATIENT_TRANSFER_ORIGIN_APPOINTMENT_LOCKED`, `PATIENT_TRANSFER_NOT_ALLOWED`, `PATIENT_TRANSFER_INVALID_TARGET`, `PATIENT_MERGE_CONFLICT` (con su `blocking`), `PATIENT_MERGE_CHANGES_PAST_REPORTS`**: mensaje dentro del diálogo, sigue usable, nada se pierde.
- **428 `patient.merge`**: lo atiende el escudo genérico de `lib/api/client.ts`; si la persona dice que no, el diálogo sigue abierto.
- **400 choque de horario** y cualquier otro error: se cierra el diálogo y el error vuelve al caller por su camino de siempre; en `cita-modal` el choque (`citas.conflicto_horario`) se convierte en el aviso de solape vía `validarCita` (`setWarn`).
- **Cancelar el diálogo**: el caller recibe `CONFIRMATION_DECLINED` (no se muestra nada; el modal queda abierto).

## Tests

`lib/agenda/patient-transfer.test.ts`: parseo (cuerpo completo, arrays ausentes, cuerpo inválido), orden fuerte primero, razones de fusión (sin permiso, `merge` null, bloqueos), `missing` (casilla de cancelaciones solo con citas, casilla de reportes solo si cambia conteos y solo en fusión), bloqueo de traslado sin permiso, payload (`intoPatientId` solo en fusión, `acceptPastReportImpact` solo si hace falta y se aceptó), clasificación de errores, lectura de las dos advertencias (ceros → suave, fallos con y sin cita conocida), `PATIENT_MOVED_BOOKING_FAILED`, choque de horario.

## Verificación

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. No se puede ver contra un BE real: cmr-be#803 no está desplegado.
