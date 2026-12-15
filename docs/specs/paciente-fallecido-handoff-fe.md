# Handoff FE: paciente fallecido (visible siempre, nunca contactado)

**BE:** `cmr-be/docs/specs/paciente-fallecido-no-se-contacta.md` (rama `feat/deceased-patient-no-contact`).
**Origen:** Caguas, 15-dic-2026. Para marcar a un paciente fallecido, la usuaria pulsó «Desactivar»
en la ficha (`app/(app)/patients/[id]/layout.tsx`, `deactivate()` → `deletePaciente`). La ficha
desapareció de las listas, nunca le pidió el motivo, y la marca de fallecido quedó en `false`.

## Lo que sirve el BE

1. **`DELETE /api/v2/patients/:id?reason=deceased`** (`reason` es opcional y su único valor es
   `deceased`; cualquier otro responde 400).
   - Con `reason=deceased` **no desactiva**: marca `deceased = true` y deja la ficha activa y
     visible, aunque ya estuviera oculta. Responde 204 como siempre.
   - Sin motivo es la baja de siempre (`active = false`).
2. **Marcar o quitar la marca a mano:** `PUT /api/v2/patients/:id` con `{ "deceased": true|false }`
   (v1: `fallecido`). Ya existía.
3. **Bloqueo:** cualquier intento de agendar, escribir o llamar a un paciente fallecido responde
   **409** con este cuerpo:
   ```json
   { "error": { "code": "PATIENT_DECEASED", "labelKey": "patients.deceasedNoContact",
     "message": "The patient is marked deceased: …", "patientId": "…" } }
   ```
   Lo dan estas puertas:
   - cita nueva y reagendar;
   - sesión de servicio nueva o reagendada, agendar múltiple y trenes;
   - reserva en lista del mostrador;
   - enviar notificación al paciente;
   - SMS del horario;
   - factura por email a la dirección del paciente (a una dirección tecleada sí se envía);
   - «devolver llamada» de una llamada ligada al paciente.
4. **Teléfono:** en la lista del día y en `GET /appointments/range`, el `phone` de un fallecido sale
   `null`.

## Lo que tiene que hacer el FE

1. **«Desactivar» pregunta el motivo** en el mismo diálogo de confirmación, con dos opciones:
   «Fallecido» (envía `?reason=deceased`) u «Otro motivo» (sin parámetro).
   - Con «Fallecido», el texto del diálogo cambia: «El paciente seguirá visible en las listas y el
     historial, pero no se le podrá agendar, llamar ni escribir».
   - Tras confirmar con «Fallecido», **no se navega** a `/patients`: la ficha se queda y muestra la
     insignia.
2. **Acción «Marcar como fallecido» / «Quitar marca de fallecido»** en el menú de la ficha, con
   confirmación. Llama a `PUT { deceased }`.
3. **Insignia «Fallecido»** (`patients.deceased`) en la cabecera de la ficha, en el buscador y en las
   listas de pacientes: el campo `deceased` ya viene en el paciente.
4. **El 409 `PATIENT_DECEASED`** se muestra con su `labelKey` en un toast claro, no como un error
   genérico.
   - Mejor aún: con `deceased = true`, los botones de agendar, enviar SMS o email y devolver llamada
     salen deshabilitados, con un tooltip que explica el motivo.
5. **i18n** (es/en):
   - `patients.deceased`: «Fallecido»
   - `patients.deceasedNoContact`: «Paciente fallecido: no se le agenda, llama ni escribe. Si es un
     error, quite la marca en su ficha.»
   - `patients.deactivateReason.deceased`: «Fallecido»
   - `patients.deactivateReason.other`: «Otro motivo»
   - `patients.markDeceased`: «Marcar como fallecido»
   - `patients.unmarkDeceased`: «Quitar marca de fallecido»

Copia los nombres de campo de la respuesta real de `/api/v2`. No los copies del DTO.
