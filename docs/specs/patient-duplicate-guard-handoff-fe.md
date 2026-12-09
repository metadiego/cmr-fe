# Handoff FE — el control de pacientes duplicados (BE #857, en producción desde 9-dic-2026 11:57)

**Urgente.** Hoy en Caguas no se pudo crear «Edwin Ramos Hernández»: el BE respondió 409
`PATIENT_POSSIBLE_DUPLICATE` y el formulario de «Nuevo paciente» no sabe qué hacer con él. Salió un
mensaje suelto y no había forma de seguir. El paciente lo creé yo por API.

Spec del BE: `cmr-be/docs/specs/patient-duplicate-guard.md`.

Aparte, el BE está corrigiendo la regla de nombres: hoy «Edwin Ramos Hernández» chocaba con seis
«Edwin Ramos <otro segundo apellido>» que tienen otro teléfono. Con el arreglo, eso deja de avisar.
**Pero el FE tiene que manejar el aviso igual**, porque un aviso legítimo seguirá existiendo.

## Dónde

El formulario compartido de paciente: «Nuevo paciente», con el texto «Solo el nombre es
obligatorio…» de `messages/es.json`. Se usa en `/scheduling/appointments` y en todos los sitios que
crean o editan un paciente. Es **una pieza compartida**, no un parche por pantalla.

## 1. Aviso en vivo mientras se escribe (no bloquea)

`POST /api/v1/pacientes/verificar-duplicado`, también `/api/v1/patients/duplicate-check`.
- Cabecera `X-Tenant-ID` = centro. Lee UN solo centro.
- Cuerpo: los campos del formulario (`nombres`, `apellidos`, `fechaNacimiento`, `sexo`, `telefono`,
  `whatsapp`, `telCasa`, `telOficina`; al editar, `pacienteId`). No guarda nada.

Respuesta real, verificada en producción:

```json
{ "data": { "matches": [ { "id": "c0000b23-…", "firstName": "EDWIN", "lastName": "RAMOS RODRIGUEZ",
  "medicalRecordNumber": "14685", "dateOfBirth": null, "phoneLast4": "0082",
  "rule": "warn-name", "strength": "middle-or-extra" } ], "total": 6 } }
```

Muestra la lista bajo los campos con nombre, récord, fecha de nacimiento y los últimos 4 del teléfono.
Cada fila tiene «Abrir / agendar este paciente», que usa el existente en lugar de crear uno.

## 2. Al guardar

> **Cambio del 9-dic-2026 (BE PR #865, cuando esté en producción).** Decisión del dueño: «el software
> tiene que andar solo». Solo `PATIENT_DUPLICATE` sigue siendo 409. Los otros dos códigos dejan de
> salir: el paciente **se guarda** (201 al crear, 200 al editar) y la respuesta trae, junto al paciente,
> `duplicateWarnings: { matches, total }` (mismo formato que la verificación; el campo no aparece si no
> hay avisos). En cada `match`, `rule` dice qué mostrar:
> - `needs-family-link`: «Mismo teléfono y nombre muy parecido: ¿es familiar?». Ofrecer el paso
>   «Familiar de» sobre el paciente YA creado: `POST /api/v1/pacientes/:id/familia`
>   `{ relatedPatientId, relationTypeId }`.
> - `warn-phone` / `warn-name`: aviso de posible duplicado, con «Abrir este paciente» por si se
>   equivocaron (el nuevo ya está creado).
>
> Nada bloquea. `acknowledgedPatientIds` y `familyLinks` se siguen aceptando: los ids reconocidos no
> vuelven en `duplicateWarnings`. La tabla de abajo describe el comportamiento ANTERIOR y solo sirve
> mientras #865 no esté desplegado.

Antes del 9-dic, los tres 409:

El cuerpo del error trae `code`, `labelKey`, `message` y `matches` (mismo formato que arriba).

| `code` | Qué hace la pantalla |
|---|---|
| `PATIENT_DUPLICATE` (`patients.duplicate.refused`) | Mismo nombre y mismo teléfono. **No se puede crear.** Mostrar el existente con «Abrir / agendar». |
| `PATIENT_POSSIBLE_DUPLICATE` (`patients.duplicate.possible`) | Mostrar los candidatos y un botón **«No es ninguno de estos, crear igual»**. Al pulsarlo, reenviar el MISMO cuerpo más `acknowledgedPatientIds: [ids de matches]`. |
| `PATIENT_NEEDS_FAMILY_LINK` (`patients.duplicate.needs_family_link`) | Mismo teléfono y nombre muy parecido. Paso «Familiar de»: elegir el candidato y la relación (`GET /api/v1/pacientes/tipos-de-relacion`). Reenviar con `familyLinks: [{ relatedPatientId, relationTypeId }]` (máximo 10). |

Etiquetas siempre por `labelKey`. Nunca el `message` en inglés ni un texto genérico.

Verificado: así creé a Edwin (`POST /api/v1/pacientes` con `acknowledgedPatientIds` de los 6) y
respondió 201. Su id es `c143aec0-2383-408c-8c0c-daec31036336`.

## 3. Ficha del paciente

Recuadro «Familia» con:
- `GET /api/v1/pacientes/:id/familia`;
- `POST /api/v1/pacientes/:id/familia` con `{ relatedPatientId, relationTypeId }`;
- `DELETE /api/v1/pacientes/:id/familia/:linkId`.

En configuración, el CRUD de tipos de relación: `GET/POST/PUT /api/v1/pacientes/tipos-de-relacion`.

## Comprobar

1. En Caguas, crear un «Edwin Ramos» con un teléfono nuevo. Sale el aviso; «crear igual» guarda.
2. Repetir con el nombre y el teléfono de un paciente existente. No deja, y ofrece abrir el existente.
3. Si llamáis por `/api/v2`, copiad los nombres de campo de la respuesta REAL: hay un traductor en
   medio.
