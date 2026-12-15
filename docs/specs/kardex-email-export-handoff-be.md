# Handoff BE: Email en Kardex necesita un recurso nuevo en el motor de export

**Origen:** dueño, 30-nov-2026 — tras arreglar «Imprimir» en Kardex (cmr-fe commits ae5751b1,
5bbf6b56, 99c2742a), pidió que CSV y Email funcionen también. CSV ya funciona (se genera en el FE,
sin BE) y quedó verificado en vivo en los dos modos. Email no existe como botón en Kardex.

## Lo verificado: por qué no hay botón Email ahí

`components/reports/report-actions.tsx` solo muestra el botón Email cuando el caller le pasa un
`exporter` (la función que llama a `POST /export` del motor genérico de BE). `app/(app)/inventory/
kardex/page.tsx` únicamente pasa `csv` (generado en el cliente con `lib/inventory/*-csv.ts`), nunca
`exporter` — por eso el botón ni se renderiza, no es un bug, es que falta conectar el recurso.

El motor de export (`POST /api/v2/export`, `GET /api/v2/export/config`) ya existe y lo usan dos
pantallas (`lib/api/day-summary.ts`, `lib/api/doctor-summary.ts`), cada una con su propio
`recurso`: `frontdesk-day-summary` y `appointments-doctor-summary` (son los únicos dos que aparecen
hoy en `lib/api/schema.d.ts`, confirmado por grep). Kardex no tiene ninguno.

## Lo que falta: un recurso de Kardex en el motor de export

Kardex tiene 5 vistas (`KardexTab` en la página: `daily`, `owner`, `summary`, `delivery`,
`purchasesRefunds`) más el modo `overview` (todos los productos). Cada una ya tiene su propia
generación de CSV en el cliente (`lib/inventory/kardex-csv.ts`,
`lib/inventory/delivery-control-csv.ts`, `lib/inventory/purchases-refunds-csv.ts`,
`lib/inventory/kardex-overview-csv.ts`) y su propio HTML impreso (vía
`components/reports/report-actions.tsx` + `lib/reports/print-document.ts`, el mismo letterhead
que todo reporte).

Pedido: agregar al menos un `recurso` (o uno por vista, decisión de BE) que reciba los mismos
parámetros que ya reciben los GET existentes (`productId?`, `from`, `to`, `centerId`, y para
`overview` sin `productId`) y devuelva el PDF para email (y, si BE prefiere mover también la
descarga ahí, el CSV) — igual al patrón de `frontdesk-day-summary`, logueado en `/export/jobs`.

## Lo que el FE hace apenas exista

Cero patrón nuevo: pasar `exporter={(format, channel, destination) => exportKardex({...}, centerId)}`
a cada `<ReportActions>` de `app/(app)/inventory/kardex/page.tsx`, igual que
`components/patient-desk/day-summary-dialog.tsx` ya hace con `daySummaryExport`. El botón Email
aparece solo (gate `exporter &&` ya existe en `report-actions.tsx`).
