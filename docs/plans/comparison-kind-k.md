# Plan: tipo (k) en la comparación de motores

Acompaña a cmr-be #927 (spec `cmr-be/docs/specs/therapy-availability-compare-span-and-kind-k.md`).
**Se mezcla después de be#927**: sin él, el filtro `k` da 400 y ninguna fila lo lleva.

## Lo que cambia

1. `EXPECTED_KINDS` pasa a `lib/resources/engine-compare.ts` (puro, se puede probar con node) con
   `"k"`; `lib/api/availability-engine.ts` lo re-exporta. El filtro «Tipo» del reporte lo ofrece.
2. `messages/{es,en}.json`: `resources.comparison.kind.k` y `kindShort.k`; los textos de (c) y (j)
   dicen «durante la sesión» en vez de «a esa hora» (be#927 mira toda la sesión).
3. Prueba nueva: cada tipo de `EXPECTED_KINDS` tiene sus dos etiquetas en es y en.

## Comprobación

`npm test`, `npm run typecheck`, eslint de lo tocado, `npm run build`. En pantalla, tras desplegar los
dos: nueva comparación de Caguas, las filas de EMPOWER salen como «(k) el puesto es la persona».
