# Plan (FE) — PR 4: retirar los campos viejos del personal y del acceso

Par del BE: `cmr-be` rama `feat/retire-old-staff-fields`, spec `docs/specs/retire-old-staff-fields.md`,
plan `docs/plans/retire-old-staff-fields-pr4.md` §F, inventario `docs/plans/retire-old-staff-fields.md` §6.
**Se despliegan juntos: primero el BE, luego este.** Entre los dos, Recursos › Configuración puede fallar al
guardar unos minutos (el FE viejo manda `staffRole`).

## Qué cambia

### API (`lib/api`)
- Fuera los wrappers muertos (sin llamadas): `getCargos`, `getPersonalCentros`, `updatePersonalCentros`
  (`personal.ts`); `getAsignaciones`, `updateAsignacion`, `revokeAsignacion`, `assignCenter` y sus tipos
  (`profiles.ts`); `assignRoleToProfile`, `removeRoleFromProfile` (`rbac.ts`).
- `StaffEditable` sin `jobTitle`/`capabilities`. `Rol` y `updateRole` sin `allCenters`.
- Invite (`InvitePayload`): ya no manda `centerId`, `rolClave`, `tipoAsignacion` ni `validUntil`. La ficha de
  una persona nueva la crea el BE en el centro de origen de quien invita; los puestos se guardan justo después
  en el centro **de la ficha** (se busca en todos los centros legibles, no solo el activo).
- Clonar acceso: sin el contador `asignaciones`.
- Recursos: `staffRole` → `staffFunction`, `effectiveStaffRole` → `effectiveStaffFunction`, ocupación del día
  `staffRole` → `staffFunction`.
- `lib/api/schema.d.ts` **editado a mano** (`gen:api` necesita el BE del PR 4 levantado): fuera las rutas
  `staff|personal/job-titles|cargos`, `staff|personal/:id/centers|centros`,
  `profiles/:id/assignments|asignaciones(/:asigId)`, `profiles/:id/roles(/:rolId)` con sus operaciones y
  esquemas (`SetCentrosPersonalDto`, `*AsignacionDto`, `AsignacionEntity`, `AssignRolDto`, `PerfilRolEntity`);
  campos `jobTitle`/`capabilities`/`serviceCenters` del personal, `centerId`/`tipoAsignacion` del invite,
  `allCenters` de roles, y `staffRole` → `staffFunction`. **Regenerar con `npm run gen:api` cuando el BE esté
  desplegado** y comprobar que no hay diferencias de tipos.

### Pantallas
- Personal: la búsqueda local mira solo el nombre (como `q` del BE). «Vincular con el EHR» sugiere el rol del
  EHR desde las **funciones** de la persona (`lib/personal/ehr-role-suggestion.ts`): doctor → Doctor,
  nurse → Nurse, technician sigue ambiguo; dos funciones con rol distinto = no se marca nada.
- Invitar: la lista de personas sin cuenta ya no muestra el cargo.
- Roles: fuera la casilla «Opera en todos los centros» (Enter ya guarda: no queda nada irreversible).
- `read_only` fuera de las claves de rol, de los roles retirados y de las etiquetas; alias `centros.cambiar`
  fuera.
- Panel (secciones) y columna «personal» de un tablero: las opciones salían de `staff.capabilities`; ahora son
  las funciones de tarea + la palabra ya guardada si no es una de ellas (`functionWordOptions`). El BE resuelve
  palabras viejas (`enfermera`) y slugs por igual (`functionOfWord`).
- Recursos › Configuración: el campo libre «Cargo que lo atiende» es un selector de función de tarea
  (Técnico / Enfermera / Médico) + «No necesita persona». En las líneas de consumo, la opción nula dice lo que
  significa en esa línea: «Como el recurso (Técnico)» o «No necesita persona» (`lib/resources/seat-functions.ts`).

## Pruebas
- `node --test` 1781 → 1787: `seat-functions` (+4), `ehr-role-suggestion` (7 → 9), `responsibilities`
  (se cambian 2 pruebas de funciones borradas por 2 de las nuevas), `line-staff-warning` y `access-roles`
  actualizadas.
- `typecheck`, `lint` (0 errores), `build`: verdes.

## Pendiente / a comprobar con el BE desplegado
- `gen:api` contra el BE del PR 4 (ver arriba).
- Que el invite sin `centerId` crea la ficha donde dice el spec y que `setStaffPositions` en el centro de la
  ficha funciona para quien invita desde otro centro.
- La forma exacta del resultado de clonar acceso (se asume que `roles` y `permisos` siguen).
- `byRole` de la ocupación del día no se tocó (el spec no lo nombra).
