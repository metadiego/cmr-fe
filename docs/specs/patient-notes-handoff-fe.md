# Handoff FE — notas del paciente

Backend: cmr-be `feat/visit-notes-author` (spec `cmr-be/docs/specs/patient-notes.md`). **No usar en
producción hasta que ese PR esté desplegado** (si el FE llama antes, el endpoint responde 404).

## Qué es

Una nota es del **paciente**, con autor y hora. Opcionalmente trata de **una** cita médica o **una**
sesión de terapia del mismo paciente; sin vínculo es una nota general. Solo se agregan (no se editan
ni borran). Las notas viejas por cita (`appointments.notes` / `frontdesk_sessions.notes`, las del SMS)
siguen existiendo aparte y sin autor.

## Endpoints (v2; v1 `pacientes/:id/notas`)

### `GET /patients/:id/notes`

- Permiso: `patients.read`. Paciente fuera del alcance de lectura → **404**.
- Query (opcional): `appointmentId`, `sessionId` (filtran), `centerIds` (coma; acota; un centro no
  autorizado → 403).
- Devuelve las notas de los centros donde la persona lee pacientes, **de la más reciente a la más
  antigua**, máximo 200:

```ts
interface PatientNote {
  id: string
  patientId: string
  text: string
  appointmentId: string | null
  sessionId: string | null
  clinicId: string | null
  clinicName: string | null
  authorStaffId: string | null
  authorName: string | null      // «nombre apellido»; null = la escribió una integración (SMS, clave)
  channel: "app" | "api" | "mcp" | "system" | "import"
  createdAt: string              // ISO, instante (mostrar en hora de la clínica)
}
```

### `POST /patients/:id/notes`

- Permiso: `patients.notes.write` (nuevo; se otorga a quien hoy tiene `appointments.update`,
  `frontdesk.update` o `patients.update`). Se comprueba **en el centro donde cae la nota**.
- Body: `{ text: string, appointmentId?: string, sessionId?: string }`.
  - `text` se recorta; 1–1000 caracteres (400 si no).
  - A lo sumo uno de `appointmentId` / `sessionId` (los dos → 400).
  - La cita/sesión debe ser del mismo paciente (400) y legible por la persona (404).
- Centro de la nota: el de la cita/sesión vinculada; sin vínculo, el `X-Tenant-ID`; sin él, el del
  paciente. Mandar `X-Tenant-ID` = centro de la fila de Citas al escribir una nota general.
- Responde la nota creada (`PatientNote`).

Errores: 400 `VALIDATION_ERROR` (`labelKey` `patients.notes.one_link` / `patients.notes.other_patient`
o el de longitud), 403 sin permiso en ese centro, 404 paciente/cita fuera de alcance.

## Cambio en Citas (`components/appointments-day/patient-dialog.tsx`)

1. `lib/api/`: `listPatientNotes(patientId, { appointmentId?, sessionId? })` y
   `addPatientNote(patientId, { text, appointmentId?, sessionId? }, centerId)` (header = `centerId`).
   Sustituyen a `getVisitNotes` / `addAppointmentNote` / `addSessionNote` de `lib/api/record-notes.ts`
   en el modal (esos se quedan para quien lea las notas viejas por cita).
2. Cuadro «Agregar nota»:
   - Un selector o casilla «Sobre esta cita» (por defecto **marcado**), que manda
     `appointmentId = row.id` si `row.kind === "medical"`, o `sessionId = row.id` si es terapia.
   - Desmarcado = nota general.
   - Límite 1000 (no 500).
   - Permiso: `useCanInCenter("patients.notes.write", row.centerId)`.
3. Lista: una sola lista del paciente (newest first). Cada nota muestra el texto y debajo, en gris:
   - `authorName` (o «Sistema» si es null) y la fecha/hora (`dateAndTime`);
   - si `appointmentId`/`sessionId`, «Cita del {fecha}», con la fecha sacada de la lista de citas que
     el modal ya carga;
   - si es de la cita de la fila, una marca «Esta cita».
4. Notas viejas (texto de la cita, sin autor): mostrarlas aparte, colapsadas, como «Notas anteriores
   de la cita», solo si existen (`getVisitNotes`).
5. Tests en `lib/` de cualquier lógica nueva (agrupar/etiquetar), como `patient-panel.test.ts`.
