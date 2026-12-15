# Handoff FE: reporte «Saldo de servicios» (comprado / aplicado / por aplicar / devuelto / transferido)

**Pedido del dueño (9-dic-2026):** «¿Tenemos algún reporte de NPT de comprados, por aplicar y aplicados?». Se
construyó el reporte GENERAL: vale para cualquier servicio/producto vendido en paquetes de sesiones (NPT Stem
Cells, sku `CMALA01`, es solo un caso).

- Spec del BE: `cmr-be/docs/specs/saldo-de-servicios.md`. Plan: `cmr-be/docs/plans/saldo-de-servicios.md`.
- PR del BE: cmr-be #860 (rama `feat/service-balance-report`). **Hasta que esté en `main` y
  desplegado, los endpoints responden 404.**

## 1. Endpoints (usar `/api/v2`)

### Resumen: `GET /api/v2/billing/reports/service-balance`

| Query | Tipo | Qué es |
|---|---|---|
| `productIds` | uuid, separados por coma | Servicios/productos. Omitido = todos los que tengan paquetes |
| `from` | `YYYY-MM-DD` | Fecha de compra desde (inclusive) |
| `to` | `YYYY-MM-DD` | Fecha de compra hasta (inclusive) |
| `onlyPending` | `true`/`false` | Solo las compras con algo por aplicar |
| `centerIds` | uuid, separados por coma | Centros. Omitido = todos donde la persona tiene el permiso |

Respuesta (`data`):

```json
{
  "rows": [
    { "productId": "…", "sku": "CMALA01", "productName": "NPT Stem Cells",
      "clinicId": "…", "clinicName": "CMR Caguas", "patientCount": 32, "purchaseCount": 33,
      "purchased": 88, "received": 0, "applied": 60, "refunded": 1, "transferred": 0,
      "replaced": 0, "pending": 27 }
  ],
  "totals": { "patientCount": 32, "purchaseCount": 33, "purchased": 88, "received": 0,
              "applied": 60, "refunded": 1, "transferred": 0, "replaced": 0, "pending": 27 }
}
```

### Detalle por paciente: `GET /api/v2/billing/reports/service-balance/patients`

Mismos filtros + `page` (desde 1) y `limit` (por defecto 50, **máximo 500**). Respuesta paginada estándar
(`data[]` + `meta.pagination`). Una línea por **compra** (paciente × servicio × factura × centro):

```json
{ "clinicId": "…", "clinicName": "CMR Caguas",
  "patientId": "…", "patientName": "Pérez, Ana", "recordNumber": "12345",
  "productId": "…", "sku": "CMALA01", "productName": "NPT Stem Cells",
  "invoiceNumber": "C-001234", "purchaseDate": "2026-11-03",
  "purchased": 3, "received": 0, "applied": 2, "refunded": 0, "transferred": 0,
  "replaced": 0, "pending": 1, "lastAppliedDate": "2026-12-01",
  "legacy": false, "packageIds": ["…"] }
```

> Los nombres de campo están copiados del código del BE (todos nacieron en inglés y `/api/v2` los sirve tal
> cual: lo prueba `service-balance.clinic-scope.integration.spec.ts`). **Antes de cerrar la pantalla,
> compararlos con la respuesta real de producción** una vez desplegado.

### Qué significa cada número (para los tooltips)

| Campo | Columna | Significado |
|---|---|---|
| `purchased` | Comprado | Sesiones compradas en ese centro |
| `received` | Recibido | Sesiones que llegaron por transferencia desde otro centro (no se suman a Comprado para no contar dos veces la misma compra) |
| `applied` | Aplicado | Sesiones entregadas/aplicadas |
| `pending` | Por aplicar | Lo que le queda al paciente (solo paquetes activos, igual que el mostrador) |
| `refunded` | Devuelto | Sesiones devueltas |
| `transferred` | Transferido | Sesiones enviadas a otro centro |
| `replaced` | Reemplazado | Lo que un cambio de protocolo pasó a otra terapia |
| `lastAppliedDate` | Última aplicación | Última visita atendida en el mostrador que consumió la compra; vacío si nunca se aplicó aquí (p. ej. lo aplicado en el legado) |

Siempre se cumple, por fila: `Comprado + Recibido = Aplicado + Devuelto + Transferido + Por aplicar + Reemplazado`.
Las columnas `Recibido` y `Reemplazado` pueden ocultarse cuando valen 0 en todo el resultado.

## 2. Pantalla

- **Ruta**: `/reports/service-balance`. **Ítem de menú** (BE): `clave: "service-balance"`,
  `labelKey: "nav.serviceBalance"`, grupo `g-servicios`, `orden: 13`, permiso `reports.service_balance.read`.
  Añadir al manifiesto `lib/nav/manifest.ts`:
  `{ clave: "service-balance", route: "/reports/service-balance", group: "reports", order: 7 }`
  (sin esta fila el agrupador lo cae a un bucket aparte).
- **Toda la pantalla** (`PageContainer` ancho completo, como `reports/sales-by-group`). Diseño: barra de filtros
  arriba, fila de tarjetas de totales, tabla resumen y debajo la tabla de detalle con cabecera fija y scroll
  propio. Mismo estilo que los demás reportes.
- **Filtros** (barra superior):
  - Servicios: selector múltiple de productos (reusar `components/inventario/producto-picker` o su variante
    múltiple). Vacío = todos.
  - Centros: el selector de centros de arriba, con `useReportClinics("reports.service_balance.read")`.
  - Rango de fecha de compra: dos `DatePicker` (`from`, `to`), opcionales.
  - Interruptor «Solo con pendiente» (`onlyPending=true`).
- **Tarjetas de totales** (de `totals`): Pacientes, Comprado, Aplicado, Por aplicar (destacada), Devuelto,
  Transferido.
- **Tabla resumen** (`rows`): Servicio (nombre + sku), Centro, Pacientes, Compras, Comprado, Recibido, Aplicado,
  Por aplicar, Devuelto, Transferido, Reemplazado. Clic en una fila = filtra el detalle a ese servicio y centro.
- **Tabla de detalle** (paginada en el BE): Centro, Récord, Paciente, Servicio, Factura, Fecha de compra,
  Comprado, Aplicado, Por aplicar, Devuelto, Transferido, Última aplicación. **El paciente sale siempre con
  nombre + récord + centro** (regla del dueño). Clic en el paciente → su ficha.
- **Acciones**: `components/reports/report-actions.tsx` (Imprimir · CSV). El CSV se arma en el cliente con
  `csv` (`toCsv` de `lib/caja/export.ts`), como `lib/inventory/delivery-control-csv.ts`: un fichero
  `lib/reports/service-balance-csv.ts` puro y probado. Para el CSV del detalle, pedir todas las páginas con
  `limit=500` hasta cubrir `total`. Las cabeceras salen de i18n.
- **i18n** (`messages/es.json` y `en.json`): `nav.serviceBalance` («Saldo de servicios» / «Service balance») y
  un bloque `serviceBalance.*` con título, filtros, columnas y tooltips. Nada de texto en el componente.
- **Estados**: cargando, vacío («No hay compras con estos filtros»), error con `toastError`. Un 403
  (`CENTROS_NO_AUTORIZADOS`) = se pidió un centro sin permiso.

## 3. Permiso

- Nuevo: `reports.service_balance.read`. Lo crea la migración del BE y **se lo da a quien hoy tiene
  `reports.group.read`** (Ventas por grupo: gerencia y quien factura, decisión del dueño del 19-ago). Admin lo
  tiene por `'*'`. Desde ahí se cambia en la pantalla de roles.
- La pantalla y el ítem solo aparecen con ese permiso (el menú ya sale solo de permisos).

## 4. Verificación (QA)

Con NPT (`CMALA01`) en Caguas, desde el 3-nov-2026, el 9-dic el resumen debía dar del orden de 32 pacientes,
88 comprado, 60 aplicado, 1 devuelto y 27 por aplicar (cifras leídas en producción ese día; cambian con cada
visita). Bayamón no tiene paquetes de NPT: con solo Bayamón, el resultado sale vacío.
