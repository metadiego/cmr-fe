# Handoff FE: control de pacientes duplicados y vínculos familiares

Estado: handoff, 8-dic-2026; actualizado 9-dic-2026 (búsqueda en todos los centros, cmr-be#864) y 9-dic-2026 noche (vuelve a bloquear; motivos). Spec del BE: `cmr-be/docs/specs/patient-duplicate-guard.md` (PR del BE:
rama `feat/patient-duplicate-guard`). Se construye **después** de que el BE esté en producción.

## Actualización 9-dic-2026, noche (cmr-be#864): se vuelve a bloquear

Ese día main tuvo dos cambios del BE (be#865, be#866) que dejaron de bloquear: todo se guardaba y volvía en
`duplicateWarnings`. El dueño lo revirtió por la noche, manteniendo los arreglos de coincidencia:
**un duplicado no se guarda**. Lo que cambia para el FE respecto a lo que construyó fe#185:

| Código 409 | Reglas (`rule`) | Qué hace la pantalla |
|---|---|---|
| `PATIENT_DUPLICATE` | `same-person` (mismo nombre y teléfono) **y** `same-name-and-birth-date` (mismo nombre exacto y misma fecha de nacimiento, **aunque el teléfono sea distinto**) | No se puede guardar, con nada. «Abrir ficha» / «Usar este paciente» (solo si es de este centro), como ya hacía `refused`. |
| `PATIENT_NEEDS_FAMILY_LINK` | `needs-family-link` | Igual que antes: paso «Familiar de», reenviar con `familyLinks`. Un motivo no basta. |
| `PATIENT_POSSIBLE_DUPLICATE` | `warn-phone` (mismo teléfono, otro nombre) | **Cambia:** ya no basta «Es otra persona, guardar». Por cada paciente listado: vincularlo como familiar (`familyLinks`) **o escribir un motivo** (5 a 500 caracteres): `duplicateReasons: [{ relatedPatientId, reason }]`. `acknowledgedPatientIds` se acepta pero **no aclara nada**. |

- Nombres de reglas: `refuse` pasa a ser `same-person`; `warn-name` pasa a ser `same-name-and-birth-date`
  (y ahora rechaza). Ya no existe `duplicateWarnings` en la respuesta del guardado.
- Todo lo que no se aclara bloquea, aunque no se muestre: si `total` > 10, el siguiente 409 trae los
  demás. Aquí `total` sí es «faltan N».
- Nuevo: `GET /patients/:id/duplicate-reasons` → `[{ id, rule, reason, savedPatient, other, otherCenter, createdByStaffId, createdAt }]`
  (más reciente primero; `other` null = paciente de otro centro que no se puede leer). Mostrarlo en la
  ficha del paciente, junto a Familia («Comparte teléfono con … · motivo: …»).
- Textos nuevos: el campo del motivo y su ayuda («¿Por qué es otra persona?»), el error de longitud,
  `patients.duplicate.needs_link_or_reason` y el título de la sección de motivos en la ficha.
- Las tablas de abajo describen el contrato anterior a esta actualización; donde choquen, manda esta.
- **Regla de textos (dueño, 9-dic noche):** los textos nunca sugieren cómo pasar el control cambiando datos:
  ni añadir JR/SR o un segundo nombre, ni «corregir» el teléfono, ni cambiar la fecha de otro paciente. Los
  usuarios lo harían en todas partes. La única salida que se explica es escribir la fecha de nacimiento real
  cuando falta (padre e hijo), y elegir paso a paso: mismo paciente / familiar / otra persona.

## Para qué

El equipo crea 10-15 pacientes duplicados al mes. El BE ahora:
- **rechaza** el mismo nombre con el mismo teléfono;
- **exige un vínculo familiar** cuando el nombre es muy parecido y el teléfono es el mismo (la mamá y el
  hijo con el número de ella);
- **avisa** en los casos débiles y guarda tras confirmar.

Desde el 9-dic (dueño, cmr-be#864) busca en **todos los centros**, no solo en el que se escribe: se
había creado en Caguas un «Perez, Juanito» con el mismo teléfono que ya existía en Bayamón. Las reglas
son las mismas; un paciente de otro centro se usa desde allí o se mueve con el flujo «paciente de otro
centro» (be#803).

Los vínculos familiares son datos de verdad: se ven en la ficha de los dos pacientes.

## Contrato del BE (v2)

| Qué | Ruta |
|---|---|
| Verificar mientras se escribe | `POST /patients/duplicate-check` `{ firstName, lastName, dateOfBirth, sex, phone, whatsapp, homePhone, officePhone, patientId?, centerIds? }` → `{ matches, total }`. `centerIds` solo si la sesión no tiene un centro activo: exactamente un centro legible (400 si son varios, 403 si ninguno) |
| Crear / editar | `POST /patients`, `PUT /patients/:id` + `acknowledgedPatientIds?: string[]`, `familyLinks?: { relatedPatientId, relationTypeId }[]` |
| Familia de un paciente | `GET /patients/:id/family`, `POST /patients/:id/family`, `DELETE /patients/:id/family/:linkId` |
| Catálogo de relaciones | `GET /patients/relation-types`; `POST`, `PUT /patients/relation-types/:id` (permiso `patients.config`) |

`matches[]`: `{ id, firstName, lastName, medicalRecordNumber, dateOfBirth, phoneLast4, rule, strength, centerId, centerName, otherCenter }`,
`rule` ∈ `refuse` · `needs-family-link` · `warn-phone` · `warn-name`. Vienen ordenados del más
estricto al menos (regla, luego fuerza) y **como mucho 10**; `total` dice cuántos hay en total. Si
`total` > 10, mostrar «y N más» (un nombre corto como «María Rivera» puede coincidir con cientos).

| Campo | Qué es |
|---|---|
| `centerId`, `centerName` | Centro donde vive el paciente encontrado (`centerName` puede venir null). |
| `otherCenter` | `true` = el paciente está en un centro distinto del que se está escribiendo. |

**Enmascarado.** Si el paciente está en un centro que el usuario no puede leer (`patients.read`), el BE
manda `firstName`, `lastName`, `medicalRecordNumber` y `dateOfBirth` en **null**. `phoneLast4` solo
viene si es el teléfono que el usuario escribió (si no, null). `id`, `rule`, `strength` y los campos del
centro vienen siempre. Los tipos siguen escritos a mano en `lib/api/patient-duplicates.ts` (`gen:api` no
corre desde los worktrees).

**Vínculo familiar con otro centro** (*decisión del dueño, 9-dic-2026*): un `familyLinks` a un paciente
encontrado en otro centro se acepta **aunque esté enmascarado** (si no, no habría forma de crear al
familiar: el otro centro no puede enlazar a un paciente que aún no existe). La caja Familia lo muestra
enmascarado («Padre · paciente de otro centro»). Un vínculo a cualquier otro paciente de un centro no
legible sigue siendo 404.

Errores 409 al guardar: `{ error: { code, message, labelKey, matches, total } }` (`matches` va en
`error` mismo, **no** en `error.details`: el filtro de errores del BE quita `details`).

| Código | Qué hace la pantalla |
|---|---|
| `PATIENT_DUPLICATE` | No se puede guardar. Muestra el paciente existente con **Abrir ficha** y **Usar este paciente** (solo si es de este centro; ver «Pacientes de otro centro» abajo). Texto de ayuda: ver la regla de textos abajo (nunca sugerir JR/SR). |
| `PATIENT_NEEDS_FAMILY_LINK` | Paso «Familiar de»: por cada paciente listado, elegir la relación (selector del catálogo, en el orden `sortOrder`). Reenviar con `familyLinks`. |
| `PATIENT_POSSIBLE_DUPLICATE` | Aviso con la lista y dos acciones: **Es este paciente** (abrirlo) o **Es otra persona, guardar** (reenviar con `acknowledgedPatientIds` = los ids mostrados; basta con los 10 que llegan, los avisos más allá de 10 no bloquean). Los ids confirmados **se acumulan** entre reintentos (reenviar los de antes más los nuevos). En un 409, `total` cuenta lo que queda sin resolver, también lo que no bloquea: no mostrarlo como «faltan N por confirmar». En `warn-phone` se ofrece, opcional, marcarlo como familiar. |

Si al reenviar vuelve un 409 con pacientes nuevos (otro los creó mientras tanto), se muestran solo esos.
Un paciente enlazado como familiar en el mismo envío (`familyLinks`) cuenta como confirmado.
Error al enlazar (catálogo o ficha de Familia): 400/409 `PATIENT_FAMILY_LINK_INVALID`
(enlace consigo mismo, relación retirada, o la pareja ya está enlazada).

### Pacientes de otro centro en la lista (formulario compartido)

Todo vive en `lib/patients/duplicate-guard.ts` (`isMaskedMatch`, `matchTitle`, `matchCenter`,
`matchActions`, con tests) y se pinta en `components/clientes/duplicate-guard-panel.tsx`:

- **Legible, de otro centro**: el nombre como está guardado y, en la línea de datos, el centro primero
  («CMR Bayamón · Récord 1234 · …»).
- **Enmascarado**: «Paciente de CMR Bayamón · …0101» (sin la parte del teléfono si `phoneLast4` es null;
  «Paciente de otro centro» si `centerName` es null). Sin nombre, sin línea de récord/nacimiento y sin
  **Abrir ficha**.
- **Cualquier `otherCenter`**: nunca **Usar este paciente** en este centro. En su lugar, la ayuda
  «Este paciente está en {centro}: no se puede usar desde este centro. Hay que moverlo a este centro o
  atenderlo desde {centro}.» (claves `patients.duplicate.otherCenterHelp`, `maskedPatient`,
  `anotherCenter`, en `es.json` y `en.json`).
- El resto del flujo no cambia: rechazo, «Familiar de» y aviso funcionan igual con enmascarados.
  **Es otra persona, guardar** reconoce sus ids; el selector de relación se ofrece igual y su
  `aria-label` nombra a la persona como «Paciente de {centro}».
- El título de la lista en vivo pasa de «Pacientes parecidos en este centro» a «Pacientes parecidos».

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

Entre centros (después del deploy de cmr-be#864), con nombres inventados:
- Con un usuario que lee los dos centros, en Caguas, crear un paciente con el nombre y el teléfono de
  uno que existe en Bayamón: **rechazado**, la fila muestra «CMR Bayamón», **Abrir ficha** sí, **Usar
  este paciente** no, y la ayuda de mover/atender desde Bayamón.
- Con un usuario de un solo centro (Caguas), lo mismo: la fila sale **enmascarada** («Paciente de CMR
  Bayamón · …últimos 4»), sin nombre, récord ni **Abrir ficha**.
- Con un usuario de un solo centro, el caso «Familiar de» contra un paciente de Bayamón: elegir la
  relación, guardar, y ver en la caja Familia «… · paciente de otro centro».
- Revisar en claro y oscuro, y a ~375 px.
