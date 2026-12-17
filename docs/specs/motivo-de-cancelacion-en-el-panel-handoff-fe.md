# Handoff FE: todas las observaciones del paciente en una sola lista (con el motivo de la cancelación)

BE:
- `cmr-be/docs/specs/notas-del-paciente-con-motivos.md`
- `cmr-be/docs/specs/motivo-de-cancelacion-en-los-listados.md`

## Por qué

El 17 de diciembre de 2026, en Caguas, Maritza Berimbau (call center) trabajaba en `/scheduling/booked` con «Ver canceladas» encendido. Abrió «Ver paciente y notas» de un paciente que había cancelado, Johnny Ocasio Morales, y el panel decía «Sin notas todavía». El motivo sí estaba registrado: «PACIENTE ESTA ENFERMO/JULIXA», escrito por Dora el 16 de diciembre a las 14:22. Pero solo aparecía recortado en la columna Estado.

Lo que pide el dueño:

- El panel muestra **todas las observaciones en una lista, cada una con fecha, hora y autor**.
- El panel permite **agregar una nota nueva**.
- Esa lista es **el estándar para todas las notas u observaciones**, en cualquier pantalla donde se muestren.

## Qué sirve ya el BE

### 1. Las notas del paciente traen los motivos

`GET /api/v1|v2/patients/:id/notes` (`listPatientNotes`) ahora devuelve, mezclados con las notas y ordenados de más nueva a más vieja, los motivos de etapa.

```json
{
  "id": "6cbe7d12-…",
  "text": "PACIENTE ESTA ENFERMO/JULIXA",
  "authorName": "Dora …",
  "createdAt": "2026-12-16T18:22:50.851Z",
  "clinicName": "CMR Caguas",
  "appointmentId": "c5c3dc23-…",
  "sessionId": null,
  "channel": "app",
  "kind": "stage_reason",
  "action": "cancel"
}
```

- `kind` vale `note` para una nota escrita y `stage_reason` para el motivo de una cancelación, reagenda, «no vino» o «no atendido». Un `stage_reason` es de solo lectura.
- `action` vale `cancel`, `reschedule`, `no_show` o `not_serve`, y es `null` en una nota. Úsalo para la etiqueta: «Cancelación», «Reagenda», «No vino», «No atendido».
- El filtro `?appointmentId=` / `?sessionId=` también aplica a los motivos. Así, «las notas de esta cita» incluye su motivo.
- `authorName` es `null` cuando escribió una integración, como el asistente de voz. En ese caso hay que mostrar el canal (`channel`).
- Los cierres automáticos del sistema, como el fin del día, no vienen en la lista.

### 2. Cada fila de los listados trae su cancelación

`GET /api/v1|v2/appointments` y `GET /api/v1|v2/frontdesk/sessions` traen, en cada fila, `cancellation: { reason, byName, at } | null`. Es el mismo objeto que en la lista del día.

## Qué cambia en la pantalla

1. **Una sola lista de observaciones.** Está en `components/appointments-day/patient-notes-section.tsx`.
   - Muestra todo lo que devuelve `listPatientNotes`, notas y motivos.
   - Cada elemento lleva la fecha y la hora de Puerto Rico, el autor (o el canal si no hay persona) y el texto.
   - Si el elemento es de una visita, indica cuál («Consulta nueva · 17 dic»).
   - Los `stage_reason` llevan una etiqueta según su `action`, con un `labelKey` de i18n del tipo `patientNotes.action.cancel`. No se pueden editar.
2. **Agregar una nota** se queda como está: el cuadro de texto y la casilla «Sobre esta cita».
3. **Es el estándar.** Toda pantalla que muestre notas u observaciones de un paciente, de una cita o de una sesión usa este mismo componente y este mismo endpoint, no una lista propia. Ejemplos: el panel de la ficha, el patient desk y el call center. Si alguna pantalla tiene su propia lista, se reemplaza por esta.
4. Las notas viejas por visita (sin autor) siguen debajo, plegadas, como hoy.
5. Pruebas:
   - Un `stage_reason` de `cancel` aparece en la lista con su etiqueta, su autor y su fecha.
   - Una nota normal aparece igual que antes.
   - El orden es de más nueva a más vieja.

## Verificación

Antes de cerrar, en producción y con la sesión de alguien del call center, abrir «Ver paciente y notas» de Johnny Ocasio Morales (Caguas, paciente `55d6ab4b-2c0a-471a-b50d-686037c27ae2`). Debe verse «Cancelación · PACIENTE ESTA ENFERMO/JULIXA · Dora · 16 dic, 2:22 p. m.».
