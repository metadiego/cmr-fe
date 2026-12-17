# Plan: tipo (j) en la comparación y franjas para cualquier grupo de puestos

Acompaña a cmr-be #926 (spec `cmr-be/docs/specs/therapy-availability-staff-share-and-pool-windows.md`).
**Se mezcla después de be#926**: sin él, crear una franja sobre un grupo nuevo sigue dando 404.

## Lo que cambia

1. `lib/api/availability-engine.ts`: `EXPECTED_KINDS` gana `"j"` (el filtro «Tipo» del reporte la ofrece).
2. `messages/{es,en}.json`: `resources.comparison.kind.j` y `kindShort.j`. Se quita
   `resources.setup.pools.windowsNotYet`.
3. `components/configuracion/spot-pools-section.tsx`: deja de leer `listResources` para decidir si un
   grupo admite franjas; cualquier grupo elegido muestra `TimeWindowsSection` (con `spots` como
   capacidad, como ya hacía).

## Comprobación

`npm test` (paridad de mensajes), `npm run typecheck`, `npm run lint`, `npm run build`. En pantalla,
tras desplegar be#926: un grupo nuevo muestra sus franjas y se pueden crear.
