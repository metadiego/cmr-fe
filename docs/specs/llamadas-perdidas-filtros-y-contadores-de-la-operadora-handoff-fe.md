# Handoff FE: llamadas perdidas — filtros de fecha y contadores para la operadora

**Origen:** gerencia, a través del dueño, 17-dic-2026. En el botón «Llamadas perdidas» de
`/scheduling/booked`, la gerencia tiene en «Supervisión» los filtros Hoy, Ayer, Últimos 7 días, Este mes,
Mes pasado y Rango. La operadora, en su vista «Lista», no tiene ninguno: ve siempre la ventana fija de
30 días. Se pide:

1. Los **mismos filtros de fecha** en la vista de la operadora, para ver sus asignaciones por día.
2. Unos **mini contadores** para que ella misma vea su progreso en el rango elegido.

**No hay cambios en el backend.** Todo lo que hace falta ya existe y respeta los permisos: con
`callcenter.missed.work` solo, la operadora recibe únicamente lo suyo. Lo comprobé en el código
(`missedLogAccess` → `ownOnly(actor)` en `missed-assignment-events.service.ts`).

## Dónde

- `components/comunicaciones/callcenter/callcenter-missed-assigned-panel.tsx`: la vista «Lista». Para
  quien no es gerente ya fuerza `assignee = "me"`.
- `components/comunicaciones/callcenter/callcenter-missed-assigned-button.tsx`: hoy pasa
  `showFunnel={canAssign || canReadAll}`, así que la operadora no ve el embudo.
- Lo que se reutiliza, sin copiarlo: `CallcenterRangePicker` (`callcenter-range-picker.tsx`) con
  `QUICK_RANGE_KINDS`. Es el mismo selector de la gerencia, para que las dos vistas se vean iguales.

## Qué hacer

### 1. Filtros de fecha en «Lista»

- Poner `CallcenterRangePicker` encima de la tabla, con los presets Hoy, Ayer, Últimos 7 días, Este mes,
  Mes pasado y Rango. Por defecto, **Hoy**.
- Pasar `from`/`to` a `getMissedAssigned({ status, assignee, from, to })`. El cliente ya acepta los dos
  parámetros. Sin fechas, el backend usa la ventana de 30 días; con fechas, filtra.
- Opcional, igual que la gerencia: «Contar por» día asignado o día de la llamada (`basis`). Si se pone,
  el valor por defecto es «Día asignado».
- Aplica también a la gerencia cuando está en «Lista»: es el mismo componente.

### 2. Mini contadores de la operadora

- Fuente: `getMissedAssignedFunnel(from, to, basis?)` → `GET /api/v2/callcenter/missed-assignments/funnel`.
  Para la operadora trae solo lo suyo. Se usa `total`.
- Una fila de contadores compactos, con el mismo rango que los filtros:
  - **Asignadas** — `total.assigned`
  - **Llamadas** — `total.called`
  - **Contestaron** — `total.answered`
  - **Contactados** — `total.contacted`
  - **Registrados** — `total.registered`
  - **Agendados** — `total.booked`
  - **Minutos a la primera llamada (mediana)** — `total.minutesToFirstCall.median` (puede ser `null` →
    «—»; usar `formatHoursMinutes`)
- Debajo de cada contador, el porcentaje sobre «Asignadas» con `funnelStepPercent`, como ya hace el
  embudo de la gerencia.
- Opcional: una mini barra por día con `byDay[]` (`day`, `assigned`, `booked`) cuando el rango tiene más
  de un día.
- Nada de rankings ni de datos de otras operadoras: no llegan, y no se piden.

### 3. El embudo existente

`CallcenterMissedAssignedFunnel` usa hoy su propio `DayStepper`. Si se muestra también a la operadora,
tiene que tomar el rango del selector de arriba en vez del suyo, para no tener dos controles de fecha.

## Respuesta real (producción, 17-dic-2026, del 11 al 17-dic, llave admin)

`GET /api/v2/callcenter/missed-assignments/funnel?from=2026-12-11&to=2026-12-17` → `data` con las claves
`basis, byDay, byOperator, from, to, total, zone`. Este es su `total`:

```json
{"day":"all","staffId":"all","staffName":null,"assigned":998,"called":28,"answered":27,"contacted":0,
 "registered":6,"booked":9,"calledIn":28,"done":7,"portfolioClaimed":0,
 "bookedBy":{"operator":6,"assistant":1,"front_desk":2,"other":0},
 "minutesToFirstCall":{"median":444.7,"average":1064.1}}
```

`GET /api/v2/callcenter/missed-assigned?from=2026-12-11&to=2026-12-17&status=all` → 200.

Con la llave admin salen todas las operadoras (32 filas en `byOperator`). Con la sesión de una
operadora, `total` y `byDay` son solo suyos.

## i18n

Etiquetas por `labelKey` en `messages/*.json`. Se reutilizan las del embudo y del selector donde ya
existan (`last7`, `lastMonth`…).

## Verificación

- Entrar como una operadora del call center, solo con `callcenter.missed.work`. «Lista» muestra los
  filtros; al cambiar de Hoy a Últimos 7 días cambian la lista y los contadores; los números coinciden
  con lo que la gerencia ve de esa operadora en «Supervisión» para el mismo rango.
- Entrar como gerente: «Supervisión» queda igual.
