# Handoff BE → FE: monitores del kardex diario (lo que salió como componente) — 19-dic-2026

Origen: cuadre del NANO AER PLUS de Caguas. El dueño: «en el kardex diario para ese producto, y que
sea configurable, un monitor de las infiltraciones del periodo seleccionado». Spec del BE:
`cmr-be/docs/specs/kardex-monitor-de-infiltraciones.md` (PR metadiego/cmr-be#939).

Pantalla viva: `/inventory/kardex` (`app/(app)/inventory/kardex/page.tsx`, cliente
`lib/api/inventory-kardex.ts`). No hay endpoint nuevo: las dos llamadas que ya hace la pantalla traen
un campo más.

## Qué llega (v2, `inventory.read`, mismo `centerIds`/X-Tenant-ID de siempre)

`GET /inventory/reports/daily-kardex?productoId&desde&hasta` y
`GET /inventory/reports/kardex-summary?productoId&desde&hasta` ganan:

```ts
monitors: Array<{
  slug: string;                       // 'components' por defecto, o el configurado ('infiltrations')
  name: string | null;                // el nombre configurado por el centro («Infiltraciones»); null en el de defecto
  labelKey: string | null;            // 'inventory.kardex.monitor.components' en el de defecto; null si hay name
  compositeProductIds: string[] | null; // null = cualquier producto compuesto
  quantity: number;                   // total del periodo, viales, ya netado
  byProduct: Array<{ productId: string; name: string | null; quantity: number }>;
  rows: Array<{
    date: string;                     // YYYY-MM-DD
    sessionId: string | null;
    patientId: string | null;
    patient: { id: string; medicalRecordNumber: string | null; name: string } | null;
                                      // OBJETO, no string: el borde «el paciente viaja con su récord» lo
                                      // enriquece en toda la API. Pintar patient?.name (crash del 19-dic)
    medicalRecordNumber: string | null;
    appliedProductId: string;         // el kit que se aplicó en el mostrador (PROTOCOLO RODILLA)
    product: string | null;           // su nombre
    quantity: number;                 // viales de ESTE producto que salieron en esa sesión
    estimated: boolean;               // true = sin movimiento de inventario: composición × cantidad de la sesión
  }>;
}>
```

Cómo se cuenta (PR metadiego/cmr-be#940, 19-dic): por **sesiones asistidas** del mostrador cuyo producto
aplicado es un compuesto que contiene al producto (árbol de composición). Si la sesión movió
inventario, la cantidad es la del libro; si no (octubre de Caguas: las sesiones vienen del legado y
nuestro stock arranca en el cierre del 31-oct), es composición × cantidad de la sesión y la fila lleva
`estimated: true`. Pintar `estimated` como una marca discreta («estimado») en la fila y, si todas lo
son, junto al total.

Los nombres son los verificados contra producción tras el despliegue (ver al final).

## También en la pestaña «Control de entregas» (19-dic, pedido del dueño)
`GET /inventory/reports/delivery-control?productoId&desde&hasta` lleva el mismo `monitors[]` (misma forma,
misma fuente). Pintar la MISMA tarjeta de monitores en esa pestaña, reutilizando el componente del
kardex diario: no duplicar.

## Qué pintar
- En la pantalla del kardex, bajo la tabla por día (o junto al resumen), **una tarjeta por monitor**
  con el título (`name` o `t(labelKey)`), el `quantity` grande, el desglose `byProduct` y, desplegable,
  la tabla `rows`: Fecha · Paciente · Récord · Producto · Cantidad. El paciente enlaza a su ficha
  (`patientId`), como en el detalle del día.
- Un monitor con `quantity` 0 se muestra igual, con «0 en el periodo»: el dueño cuadra la hoja contra
  ese número.
- Los `rows` ya vienen ordenados por fecha y paciente.

## Configuración (misma pantalla de preferencias del centro)
Preferencia de centro, sección `inventory`, clave `kardexMonitors` (claves en inglés, son dato):

```json
{ "inventory": { "kardexMonitors": [
  { "productId": "<uuid>", "slug": "infiltrations", "name": "Infiltraciones",
    "compositeProductIds": ["<uuid>", "…"] }
] } }
```

Se lee y escribe con `getCentroPreferences` / `updateCentroPreferences` (`lib/api/preferences.ts`),
**leyendo la capa entera y mezclando**: el PUT guarda la capa completa. UI: en la configuración del
centro, un bloque «Monitores del kardex» con filas producto · nombre · slug · productos compuestos
(selector múltiple de productos compuestos que contienen al producto, o «cualquiera»). Permiso
`preferences.update`.

## Estado en producción
- Caguas, NANO AER PLUS (`2cf7ae8b-3cab-4f57-b4e4-76882fbdd11c`): monitor «Infiltraciones» configurado
  por el BE con los protocolos RODILLA, CODO, CADERA y HOMBRO + Infiltración Intraarticular (los kits
  ULTRA quedan fuera a propósito). Octubre 2026: 4 sesiones de PROTOCOLO RODILLA, 5 Nanos (todas
  estimadas). 1-nov a 19-dic: 11 sesiones, 13 Nanos, solo la del 1-dic con movimiento real.
- Bayamón y el resto de productos: monitor por defecto `components`.
