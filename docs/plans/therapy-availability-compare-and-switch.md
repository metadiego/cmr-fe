# Plan: comparar y cambiar el motor de disponibilidad (FE)

Spec: `docs/specs/therapy-availability-compare-and-switch-handoff.md`. BE: cmr-be#919 (en prod, `be96bcf7`).
Escrito el 17-dic-2026 tras revisar el código real del FE y del BE. Va encima de fe#190 (pestañas de configuración):
se mezcla después de ese.

## Revisado en el código

- BE `availability-engine.controller.ts`: `resources/engine` (lista, `PUT :centerId`), `…/comparisons` (POST 202,
  GET lista), `…/comparisons/:id` (reporte), `…/comparisons/:id/differences`. Las diferencias salen paginadas por el
  sobre (`meta.pagination`, interceptor `response-envelope`): el FE usa `apiFetchPaged`.
- El 428 del cambio a `new` lleva `action: resources.engine.switch`, `actionLabelKey: confirmation.action.engineSwitch`
  y `params { centerId, latestRunId, surprises }`. `apiFetch` ya pregunta y repite; el diálogo común
  (`components/confirm-action-host.tsx`) solo sabe pintar paciente/fecha/estado: se le enseña este caso con un helper
  puro (`engineSwitchSummary`) que dice las sorpresas y enlaza a la corrida.
- `GET /resources/availability` (`getAvailability`) trae `engineWarnings` solo en un centro en `new`; llega a la rejilla
  de reservas por `fromServiceAvailability` → `DaySlots` → `day-panel.tsx`.
- Panel de configuración (`app/(app)/configuration/panel/page.tsx`): fila `availabilityEngine` (tipo `otro`, valor
  texto) → enlace a la pantalla, nunca un interruptor.

## Pasos

1. `lib/api/availability-engine.ts`: tipos y llamadas.
2. `lib/resources/engine-compare.ts` (+ test): resumen del 428, clave de cada tipo esperado, si hay que refrescar
   (alguna corrida `running`), query de las diferencias.
3. Pestaña **Motor** en Configuración › Recursos (solo con `resources.engine.compare` o `resources.engine.switch`):
   - `engine-section.tsx`: motor de cada centro y su cambio; comparaciones del centro elegido (lanzar con días 1–14,
     lista que se refresca cada 3 s mientras una corre).
   - `comparison-report.tsx`: totales, «no se probó el paciente», grupos (sorpresas primero, tal como vienen) y
     diferencias con filtros (tipo, quién decidió, servicio) y páginas.
   - `?tab=engine&run=<id>` abre la pestaña en esa corrida (enlace del diálogo del 428 y del panel).
4. Diálogo común: caso `resources.engine.switch`.
5. Rejilla: aviso suave con `engineWarnings`; `agenda.rule.patientOverlap`.
6. Panel: fila del motor → enlace.
7. i18n en `es.json` y `en.json`; `npm run gen:api`; verificación (tests, typecheck, lint, build, BE local).
