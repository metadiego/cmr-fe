# Handoff FE: control de pacientes duplicados y vínculos familiares

Estado: handoff, 8-dic-2026. Spec del BE: `cmr-be/docs/specs/patient-duplicate-guard.md` (PR del BE:
rama `feat/patient-duplicate-guard`). Se construye **después** de que el BE esté en producción.

## Para qué

El equipo crea 10-15 pacientes duplicados al mes. El BE ahora:
- **rechaza** el mismo nombre con el mismo teléfono;
- **exige un vínculo familiar** cuando el nombre es muy parecido y el teléfono es el mismo (la mamá y el
  hijo con el número de ella);
- **avisa** en los casos débiles y guarda tras confirmar.

Los vínculos familiares son datos de verdad: se ven en la ficha de los dos pacientes.

## Contrato del BE (v2)

| Qué | Ruta |
|---|---|
| Verificar mientras se escribe | `POST /patients/duplicate-check` `{ firstName, lastName, dateOfBirth, sex, phone, whatsapp, homePhone, officePhone, patientId?, centerIds? }` → `{ matches, total }`. `centerIds` solo si la sesión no tiene un centro activo: exactamente un centro legible (400 si son varios, 403 si ninguno) |
| Crear / editar | `POST /patients`, `PUT /patients/:id` + `acknowledgedPatientIds?: string[]`, `familyLinks?: { relatedPatientId, relationTypeId }[]` |
| Familia de un paciente | `GET /patients/:id/family`, `POST /patients/:id/family`, `DELETE /patients/:id/family/:linkId` |
| Catálogo de relaciones | `GET /patients/relation-types`; `POST`, `PUT /patients/relation-types/:id` (permiso `patients.config`) |

`matches[]`: `{ id, firstName, lastName, medicalRecordNumber, dateOfBirth, phoneLast4, rule, strength }`,
`rule` ∈ `refuse` · `needs-family-link` · `warn-phone` · `warn-name`. Vienen ordenados del más
estricto al menos (regla, luego fuerza) y **como mucho 10**; `total` dice cuántos hay en total. Si
`total` > 10, mostrar «y N más» (un nombre corto como «María Rivera» puede coincidir con cientos).

Errores 409 al guardar: `{ error: { code, message, labelKey, matches, total } }` (`matches` va en
`error` mismo, **no** en `error.details`: el filtro de errores del BE quita `details`).

| Código | Qué hace la pantalla |
|---|---|
| `PATIENT_DUPLICATE` | No se puede guardar. Muestra el paciente existente con **Abrir ficha** y **Agendar a este paciente**. Texto de ayuda: si es otra persona con el mismo nombre (padre e hijo), añadir JR/SR o el segundo nombre. |
| `PATIENT_NEEDS_FAMILY_LINK` | Paso «Familiar de»: por cada paciente listado, elegir la relación (selector del catálogo, en el orden `sortOrder`). Reenviar con `familyLinks`. |
| `PATIENT_POSSIBLE_DUPLICATE` | Aviso con la lista y dos acciones: **Es este paciente** (abrirlo) o **Es otra persona, guardar** (reenviar con `acknowledgedPatientIds` = los ids mostrados; basta con los 10 que llegan, los avisos más allá de 10 no bloquean). Los ids confirmados **se acumulan** entre reintentos (reenviar los de antes más los nuevos). En un 409, `total` cuenta lo que queda sin resolver, también lo que no bloquea: no mostrarlo como «faltan N por confirmar». En `warn-phone` se ofrece, opcional, marcarlo como familiar. |

Si al reenviar vuelve un 409 con pacientes nuevos (otro los creó mientras tanto), se muestran solo esos.
Un paciente enlazado como familiar en el mismo envío (`familyLinks`) cuenta como confirmado.
Error al enlazar (catálogo o ficha de Familia): 400/409 `PATIENT_FAMILY_LINK_INVALID`
(enlace consigo mismo, relación retirada, o la pareja ya está enlazada).

## Pantallas

1. **Formulario compartido de paciente** (`components/clientes/paciente-form-sheet.tsx`; lo usan
   Pacientes, `whos-calling-panel`, `patient-picker-with-create` y `patient-detail`): igual que la
   verificación de récord que ya existe, llamar a `duplicate-check` con debounce cuando cambian nombre,
   apellidos o un teléfono, y mostrar los `matches` bajo los campos **antes** de guardar. Al guardar,
   manejar los tres 409 de arriba. Todo en el formulario compartido, nunca por pantalla.
2. **Ficha del paciente**: caja **Familia** con cada vínculo («Madre: MARÍA RIVERA · récord 1234»,
   enlace a su ficha), **Añadir familiar** (buscador de pacientes + relación) y **Quitar**. Si
   `otherCenter` es true: «paciente de otro centro», sin nombre ni enlace.
3. **Configuración › Relaciones familiares**: CRUD del catálogo, copiando
   `app/(app)/configuration/priority-flags/page.tsx` (activar/desactivar, sin borrado).

## Textos (i18n)

Claves que manda el BE: `patients.duplicate.refused`, `patients.duplicate.needs_family_link`,
`patients.duplicate.possible`, `patients.familyLink.invalid`, `patients.relation.child|parent|spouse|sibling|grandchild|grandparent|other`
(hijo/a, madre/padre, cónyuge, hermano/a, nieto/a, abuelo/a, otro).

## Verificación

Con una sesión real de recepción en producción, después del deploy del BE: crear un paciente con
el nombre y el teléfono de uno existente (rechazado), con el segundo nombre añadido (pide vínculo), con
otro nombre (aviso), y ver la caja Familia en las dos fichas. Borrar los pacientes de prueba al final.
