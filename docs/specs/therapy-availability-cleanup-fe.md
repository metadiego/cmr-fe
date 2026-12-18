# Disponibilidad de terapias — Plan 4, Parte 2 en el FE: fuera el motor viejo

Rama `feat/availability-cleanup-old-engine` (cmr-fe, sobre `main` `6c484b93`). Pareja del PR de cmr-be
de la misma rama (plan: `cmr-be/docs/plans/therapy-availability-model-4-cleanup.md`, «Parte 2»).

## Orden de fusión (obligatorio)

1. **Este PR del FE primero**, cuando el dueño dé por limpia la vigilancia del 18 al 21-dic-2026. Deja de
   llamar a toda ruta que el BE quita, y lee las respuestas nuevas sin romperse con las viejas.
2. **Después, el PR del BE** (no antes del 21-dic). Al desplegarse, las rutas viejas contestan 404.
3. Tras el despliegue del BE: `npm run gen:api` contra producción y un commit con `lib/api/schema.d.ts`
   (hoy aún lista las rutas viejas; nada del FE las usa, `tsc` no las necesita).

## Qué cambia en el BE (contrato)

| Antes | Después de la Parte 2 |
|---|---|
| `GET/POST /resources`, `PUT/DELETE /resources/:id` | 404 |
| `GET /resources/configuration`, `GET/PUT /resources/services/:serviceId` | 404 |
| `GET /resources/day-occupancy`, `POST /resources/patient-day` | 404 |
| `/resources/engine/*` (interruptor y comparación) | 404 |
| `GET /resources/availability` → `resource: { slug, capacity, concurrency }` | `pool: { id, name, spots } \| null` |
| `POST /resources/patient-train` → `legs[i].resourceId/resourceSlug/blocking/trainWeight` | `legs[i].perArea` y `legs[i].pool` |
| permisos `resources.engine.compare` / `resources.engine.switch` | retirados |
| fila `agenda.availabilityEngine` del panel de configuración | ya no se lista |

Siguen igual: `GET /resources/availability` (resto de campos), `POST /resources/patient-train`,
`POST /resources/train-series`, `GET /resources/legacy-availability`, `GET/PUT
/resources/recurring-booking-config`, las franjas (`/resources/time-windows`), grupos de puestos, recetas y
«juntas». El `resourceId` de una hora que no cabe es el **id del grupo de puestos** (los grupos migrados
conservan el id de su recurso viejo, así que eso ya era cierto antes).

## Qué hace este PR

- **Pantallas vivas, fuera de `GET /resources`.** El calendario de terapias
  (`components/agenda/therapy-day-scheduler.tsx` + `therapy-train-grid.tsx`) y el formulario de reserva de
  terapias (`components/patient-desk/therapy-booking-form.tsx`) leen «por área» de la receta
  (`GET /resources/recipes`) y el nombre del grupo que bloquea de `GET /resources/spot-pools`, con un solo
  gancho, `hooks/use-therapy-lookups.ts`, sobre `lib/resources/therapy-lookups.ts` (3 pruebas nuevas). Las
  dos lecturas piden `resources.read`, el mismo permiso que `GET /resources`: nadie pierde acceso. Si una
  falla, el formulario de reserva lo trata como hoy («catálogo» con reintentar).
- **Franjas por grupo de puestos.** `components/configuracion/time-windows-section.tsx` elige entre los
  grupos activos (antes, entre recursos). Copia: «Recurso» → «Grupo de puestos».
- **Configuración → Recursos** (`/configuration/resources`) queda con **Grupos de puestos, Recetas, Juntas y
  Franjas**. Fuera las pestañas «Recursos», «Consumo por servicio» y «Motor».
  **Corrección al handoff de la Parte 2:** pedía borrar esta página y `resources-config.tsx`, pero son el
  único hogar de grupos, recetas y «juntas»; se quedan, sin lo viejo. El menú sigue igual.
- **Agenda › Configuración** (`components/agenda/agenda-config.tsx`): fuera «Recursos» y «Consumo por
  servicio»; quedan Cupos, Franjas y Festivos.
- **Borrado:** `service-resources-editor.tsx`, `engine-section.tsx`, `comparison-report.tsx`,
  `lib/api/availability-engine.ts`, `lib/resources/engine-compare.ts`, `line-staff-warning.ts`,
  `service-line-body.ts`, `seat-functions.ts` (y sus pruebas); en `lib/api/resources.ts` el CRUD de
  recursos, las líneas de consumo, `planPatientDay`, `getDayOccupancy` y sus tipos. La fila del motor en el
  panel (`app/(app)/configuration/panel/page.tsx`), el resumen de la comparación en el diálogo de
  confirmación (`components/confirm-action-host.tsx`), la etiqueta `comparisonRun` de `StatusBadge`, y
  las claves i18n sin uso (`resources.*` del motor y de la lista vieja, `confirmation.engineSwitch`,
  `confirmation.action.engineSwitch`, `agenda.recursos`), en `es.json` y `en.json` a la vez.
- **Tipos.** `EngineWarning` y `JudgePool` viven en `lib/api/resources.ts`. `Availability.pool`,
  `TrainLegInfo.pool` y `TrainLegInfo.perArea` son **opcionales**: entre la fusión del FE y el despliegue del
  BE llegan las respuestas viejas, y nada las lee todavía.

## Pruebas (`npm test`): 2.314 → 2.300

+3 nuevas (`lib/resources/therapy-lookups.test.ts`). −17 quitadas, todas de código borrado:

- `lib/resources/engine-compare.test.ts` (6): el resumen y las clases de la comparación viejo/nuevo; ya no
  hay comparación.
- `lib/resources/line-staff-warning.test.ts` (5): el aviso de personal de una línea de consumo; no hay
  líneas.
- `lib/resources/service-line-body.test.ts` (2): el cuerpo del `PUT /resources/services/:id`; la ruta se va.
- `lib/resources/seat-functions.test.ts` (4): el selector de función de un recurso o línea; solo lo usaba
  la lista de recursos.

`lib/pickers/staff-pickers-scan.test.ts` pierde la excepción de `resources-config.tsx` (ya no lee personal);
`lib/agenda/booking/train-rows.test.ts` usa la forma nueva de un tramo (`perArea`, `pool`).

## Verificado y supuesto

Verificado en local (18-dic): `npm run typecheck` sin errores; `npm run lint` 0 errores (7 avisos;
`main` `6c484b93` tiene 9); `npm test` 2.300 pasan, 0 fallan; `npm run build` con las variables ficticias del CI.

**No visto en un navegador**: hace falta una sesión real. Queda para el dueño en la vista previa de Vercel
del PR, antes de fusionar: Configuración › Recursos (4 pestañas; Franjas elige grupo), Agenda ›
Configuración (Cupos, Franjas, Festivos), y reservar un tren con láser (sale «Áreas» solo en el láser; una
hora llena nombra su grupo). Supuesto, no comprobado: que la vista previa apunte a un BE que sirva
`GET /resources/recipes` y `/spot-pools` (están en producción desde la Parte 1, cmr-be #926).

## Después

- `npm run gen:api` tras desplegar el BE (punto 3 de arriba).
- Parte 3 (solo BE): borra las tablas viejas; el FE no cambia.
