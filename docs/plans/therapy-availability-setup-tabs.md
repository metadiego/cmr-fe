# Plan: pestañas de configuración del nuevo modelo de disponibilidad (fe#190)

Spec: `docs/specs/therapy-availability-setup-handoff.md`. BE: cmr-be#909/#912/#916/#919 (en prod, `be96bcf7`).
Escrito el 17-dic-2026 tras revisar el código real.

## Lo que hay hoy (revisado)

- `app/(app)/configuration/resources/page.tsx` monta `ResourcesConfig` (`components/configuracion/resources-config.tsx`):
  `PageHeader` + selector de centro de la pantalla (`useCentroPantalla("resources.read", "resources.config")`) y
  tres pestañas locales (Recursos, Consumo, Franjas). `AgendaConfig` reutiliza `ResourcesSection` (no se toca).
- `TimeWindowsSection` elige un **recurso** de `GET /resources` y lista sus franjas (`/resources/time-windows?resourceId=`).
  Su hoja `TimeWindowSheet` solo usa `id`, `name` y `capacity` del recurso.
- El cliente (`lib/api/client.ts`) ya resuelve el 428 `ACTION_REQUIRES_CONFIRMATION` (pregunta y repite con
  `X-Confirm-Action`); solo falta la etiqueta `confirmation.action.togetherRemove`.
- `ApiError.data` es el objeto `error` entero: ahí llegan `problems`, `functions`, `staffIds`, `services`, `slugs`.
- Funciones: `getFunctions()` (`lib/api/functions.ts`, `place`, `active`). Personal del centro: `listPersonalAll(…, centerId)`
  y el selector común `StaffSelectItems` (aquí / «otros»).

## Hallazgo del BE (fuera de este PR)

Crear una franja busca el id en la tabla **`resources`** (`resource-time-windows.service.ts` `resourceInScope`). Los
grupos migrados comparten id con su recurso y funcionan; un grupo **creado desde esta pantalla** no tiene recurso y su
franja respondería 404. La pantalla lo dice con un estado vacío honesto (sin truco) y se apunta en `todo/README.md`
como trabajo del BE (las franjas deben aceptar un id de grupo).

## Pasos

1. **API** `lib/api/availability-model.ts`: tipos del spec §2 y las 7 llamadas, con `centerIds` explícito
   (`oneCenterPath` + `tenantOf`) para el centro elegido en pantalla.
2. **Lógica pura con tests** (`lib/resources/`):
   - `recipe-form.ts`: receta ↔ formulario, cuerpo del PUT, qué falta, avisos del cliente (mismas reglas que
     `RECIPE_INVALID` que se pueden ver antes de guardar), problemas del 400 → claves i18n, resumen de «quién atiende».
   - `together-form.ts`: filas de la pestaña Juntas (todas las terapias del centro cruzadas con las reglas), cuerpo,
     validación (`maxRequired`, `maxTooSmall`, `selfPair`), problemas → claves.
3. **TimeWindowsSection**: acepta un `pool` fijo (`{ id, name, capacity }`) y entonces no muestra el selector de recurso.
   La hoja tipa el recurso como `Pick<Resource, "id" | "name" | "capacity">`.
4. **Componentes** (cada archivo < 600 líneas):
   - `spot-pools-section.tsx`: Panel con los grupos (nombre, puestos, estado), ⋯ editar / retirar / reactivar
     (`inUse` → «cambia o retira antes las recetas de: …»), diálogo de alta/edición; debajo, las franjas del grupo elegido.
   - `recipes-section.tsx`: tabla por terapia (minutos·por, grupo, quién atiende, avisos en línea), filtro «solo sin
     decidir» + búsqueda, contador de «sin decidir». Editar abre `recipe-sheet.tsx`.
   - `recipe-sheet.tsx` + `recipe-need-row.tsx`: el formulario completo (spec §1.1), necesidades por funciones
     (solo activas y presenciales) o persona del centro; 400 `RECIPE_INVALID` → lista de problemas dentro de la hoja.
   - `together-section.tsx`: tabla simétrica; editar (con `resources.together.config`) abre un diálogo con multiselect
     + «máximo a la vez»; tras guardar recarga el GET y avisa de `partnersGivenDefaultMax`. Sin permiso: solo lectura.
5. **ResourcesConfig**: tres pestañas nuevas (Grupos de puestos, Recetas, Juntas) junto a las viejas.
6. **i18n**: claves del spec §4 en `es.json` y `en.json` a la vez.
7. Verificación: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`; probar contra un BE local.
