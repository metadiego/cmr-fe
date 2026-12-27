# Handoff FE: «¿De qué llamada salió esta cita?» (call analytics, paso 1)

BE: `cmr-be` PR «call analytics PR 1» (rama `feat/call-analytics`), spec `cmr-be/docs/specs/call-analytics.md`
§4.1 y §6. Esta rama (`feat/call-source-modal`) es la del PR FE que construye el modal.

## Qué es y por qué

Cada cita nueva se ata a la llamada de la que salió. Eso es lo que permite contar llamada → cita → llegada por
operadora. Quien crea la cita lo dice en un paso aparte, justo después de guardarla (dueño, 22-dic: **cualquiera que
agende**, no solo las operadoras; cmr-be #954). Si no lo dice, el sistema lo adivina (mismo teléfono, misma
operadora, mismo día) y lo marca como adivinado.

Las operadoras tienen poca formación (dueño): **el modal tiene que ser muy simple**. Son dos opciones grandes con el
número y la hora, nada marcado de antemano, y un botón.

## Cuándo sale

- Sale después de **cada reserva nueva**. Todas las reservas terminan en `useBookingResult().show(result)`
  (`components/appointments-booking/booking-result-provider.tsx`, montado una vez en `app-shell.tsx`). El modal se
  encadena ahí y sale **antes del diálogo de resultado** (dueño, 23-dic). El resultado («1 cita agendada»,
  Imprimir, SMS) se abre cuando la pregunta se cierra, se guarde o no. Así lo reciben todos los formularios de
  reserva sin cablear cada uno.
  - Si el GET de `my-calls/today` falla o tarda más de 3 s, el resultado sale sin la pregunta (el BE adivina el
    origen). Con `ask: false` el resultado sale directo.
- Solo sale si `result.mode === 'booked'` y hay al menos un `items[]` con `kind === 'medical'` y `id`.
  - Nunca sale con `moved` (una reprogramación conserva el origen de la cita original), ni con `upcoming`, ni para
    sesiones de servicio.
- **El FE no decide a quién preguntar.** Llama a `GET callcenter/my-calls/today?patientId=<result.patient.id>`.
  - Con `ask: false`, no muestra nada. Es lo que recibe quien no tiene `callcenter.booking_source.write` (desde
    cmr-be #954 la tienen todos los roles con `appointments.create`). Quien no tiene llamadas propias hoy recibe
    `ask: true` con listas vacías: el modal le ofrece solo «No salió de una llamada».
  - Nunca se filtra por rol en el FE.
- **Un modal por reserva, no uno por cita** (decisión del autor, para mantenerlo simple). Si una reserva creó
  varias citas médicas (madre e hijo, por ejemplo), la elección se guarda en cada una: un `PUT` por `items[].id`.
- Si se cierra con la ✕ o con Esc, no se guarda nada y el modal no vuelve para esa reserva. El sistema adivinará el
  origen.

## Cómo se ve

```
¿De qué llamada salió esta cita?
Paciente: María Pérez

 ○ La última llamada que recibí    787-555-1234 · 10:42 am
 ○ La última llamada que hice      939-555-8877 · 11:05 am
 ○ Otra llamada de hoy  ›
 ○ No salió de una llamada
                                         [ Guardar ]
```

- **Opciones:**
  - «La última llamada que recibí»: es `lastReceived`. Se oculta si es `null`.
  - «La última llamada que hice»: es `lastMade`. Se oculta si es `null`.
  - «Otra llamada de hoy»: despliega `today[]` en el orden en que llega, con los números del paciente primero.
    - Cada fila muestra `número · hora · Entrante/Saliente`.
    - Las filas con `isPatientNumber` llevan la etiqueta «del paciente».
    - Se oculta si `today[]` está vacío.
  - «No salió de una llamada»: siempre está.
- **Guardar:**
  - Nada viene marcado. «Guardar» se activa al elegir una opción, para evitar clics por reflejo (dueño).
  - Guardar cierra el modal. Un error se muestra con su `labelKey` (ver abajo) y deja el modal abierto.
- **Formato:**
  - El número se muestra como `787-555-1234` (el API lo da en E.164: `+17875551234`).
  - Si el número es `null` (llamada con número oculto), se muestra «Número oculto».
  - La hora es `answeredAt` en la hora del centro, con el formato de hora que ya usa el resto de la app.
- **Componente:** el Dialog de shadcn, con el mismo patrón que `booking-result-dialog.tsx`. Radios grandes, una
  opción por fila, y teclado completo (flechas + Enter).

## API

Las rutas son v2 (`apiFetch`) y van envueltas en `{ data, meta }`.

### `GET callcenter/my-calls/today?patientId=<uuid opcional>`

```ts
type MyCall = {
  callId: string;
  number: string | null;          // the other party, E.164
  direction: 'entrante' | 'saliente';
  answeredAt: string;             // ISO
  isPatientNumber: boolean;       // only meaningful with patientId
};
type MyCallsToday = {
  ask: boolean;                   // false → show nothing
  lastReceived: MyCall | null;    // her latest answered inbound call of today (center clock)
  lastMade: MyCall | null;        // her latest answered outbound call of today
  today: MyCall[];                // her answered calls of today, patient's numbers first, then newest
};
```

### `PUT callcenter/booking-sources/:appointmentId`

Cuerpo `{ callId: string | null, choice: 'last_received' | 'last_made' | 'other_today' | 'none' }`:

| Opción elegida | `choice` | `callId` |
|---|---|---|
| La última que recibí | `last_received` | `lastReceived.callId` |
| La última que hice | `last_made` | `lastMade.callId` |
| Otra llamada de hoy | `other_today` | el `callId` de la fila elegida |
| No salió de una llamada | `none` | `null` |

Responde lo mismo que el GET de abajo. Si se envía otra vez, la nueva elección reemplaza a la anterior.

Rechazos (`error.details.labelKey`, o la forma en que el cliente ya lea `labelKey`): hay que añadir textos i18n para
cada uno.

| HTTP | labelKey | Qué decir |
|---|---|---|
| 403 | `callcenter.booking_source.not_creator` | «Solo quien creó la cita puede decir de qué llamada salió.» |
| 404 | `callcenter.booking_source.appointment_not_found` | «No se encontró la cita.» |
| 422 | `callcenter.booking_source.reschedule` | (no debería pasar: el modal no sale en `moved`) |
| 422 | `callcenter.booking_source.choice_mismatch` | (error de programación: `none` ⇔ `callId` nulo) |
| 422 | `callcenter.booking_source.call_not_yours` | «Esa llamada no es tuya.» |
| 422 | `callcenter.booking_source.call_not_answered` | «Esa llamada no se contestó.» |
| 422 | `callcenter.booking_source.call_other_day` | «Esa llamada no es del día en que se creó la cita.» |
| 422 | `callcenter.booking_source.choice_direction` | (error de programación: «recibí» tiene que ser entrante y «hice», saliente) |
| 409 | — | Dos guardados a la vez: se reintenta una vez. |

### `GET callcenter/booking-sources/:appointmentId`

Pide `callcenter.read` o `callcenter.booking_source.write`. Responde
`{ appointmentId, pick: { callId, choice, pickedByStaffId, pickedAt } | null, link: { journeyId, link } | null }`.
`link` vale `picked | assistant | phone | operator`. El modal no lo necesita; sirve para enseñar el origen en el
detalle de la cita más adelante.

### La lista de llamadas

Cada fila de `GET callcenter/calls` trae ahora `appointments: { appointmentId, link }[]` (todas las citas de la
llamada, la primera es la más antigua). `appointmentId` sigue igual. Se puede enseñar «2 citas» en la fila. Es
opcional en este PR.

## Pruebas que debe tener el PR FE

- `ask: false` no muestra el modal.
- `mode: 'moved'` no llama al API.
- Solo con sesiones de servicio, no llama al API.
- Sin `lastMade`, se oculta esa opción.
- «Guardar» está desactivado hasta elegir.
- Al elegir «No salió», envía `{ callId: null, choice: 'none' }`, una vez por cita médica de la reserva.
- Un 422 se muestra con su texto y deja el modal abierto.
- Cerrar no envía nada.
- No se puede saltar (dueño, 23-dic): sin X ni «Cancelar», y Esc o un clic fuera no hacen nada. Solo si un
  guardado falla aparece «Cancelar», para que un fallo de red no deje a nadie atrapado (el BE adivina el origen).
- Sin ninguna llamada a la que apuntar (ni recibida, ni hecha, ni de hoy) no se pregunta y sale directo el resultado
  (dueño, 23-dic). No se guarda nada: la lista solo trae llamadas TERMINADAS, así que una llamada en curso mientras se
  agenda no sale en ella, y un «No salió» guardado sería un hecho falso que le gana a la adivinanza del BE.
- El aviso amarillo dice «Para continuar, selecciona una opción» (dueño, 23-dic).
- **«La llamada en curso» (dueño, 23-dic; BE metadiego/cmr-be#967, spec BE §4.1.1).** `my-calls/today` trae
  `current: { number, direction, startedAt, isPatientNumber } | null`: la llamada en la que está quien agendó AHORA
  (las listas solo traen llamadas terminadas). Si existe, va PRIMERA, como «La llamada en curso · número · hora ·
  Entrante/Saliente», sin preseleccionar. Guardar envía `{ callId: null, choice: 'current' }`; el BE la ata a esa
  llamada cuando termina. Si ya no hay llamada (ni una suya terminada hace poco), el BE responde 422
  `no_current_call` y el modal lo muestra con su texto. Con `current` presente la pregunta SÍ se muestra aunque no
  haya otras llamadas hoy.

---

# Paso 2: la pantalla del call center lee `GET statistics/calls` (FE 2)

BE: metadiego/cmr-be#969 (desplegado el 24-dic-2026) y el PR «BE 2b» (rama `feat/call-analytics-cube-gaps`), que añade el
filtro `pbx` y el acceso de quien solo tiene `callcenter.missed.assign`. Spec `cmr-be/docs/specs/call-analytics.md` §5.
**Este FE se mezcla solo con el BE 2b ya desplegado**: la página abre en `ucm-bayamon` y sin ese filtro cambiarían todos sus números.
Los reportes viejos (`callcenter/statistics`, `callcenter/missed-report`,
`callcenter/consultation-bookings`) siguen vivos hasta que esta pantalla deje de usarlos; después los retira el BE 3.

## Qué se cambia

Pantalla viva: `app/(app)/communications/callcenter/page.tsx`. Llamadas al API hoy: `lib/api/callcenter.ts`
(`getCallStatistics`, `getMissedReport`) y `lib/api/callcenter-missed-assigned.ts` (consultas agendadas).

| Hoy | Petición nueva |
|---|---|
| `journeys.totals` | `unit=calls&by=direction&direction=in` → `total` |
| `journeys.outbound` / `journeys.internal` | `direction=out` / `direction=internal` → `total` (`line=internal` también pide las internas) |
| `journeys.byLine` / `byChannel` / `byHour` / `byHandler` | `by=line` / `channel` / `hour` / `handledBy`, con `direction=in` |
| `byOutcome` (Marypili) | `by=outcome&direction=in,out,internal` (hoy cuenta todas; se ignora la fila `null`) |
| `byOperator` | `by=operator&direction=in,out,internal` (hoy cuenta todas; **los números cambian**, ver abajo) |
| `missed-report` por hora | `by=hour&direction=in` → `missed` |
| `missed-report` por extensión | `by=operator&direction=in` → `missed` (por persona, no por extensión; con `sort=missed` solo si puede ordenar personas) |
| consultas agendadas (ranking) | `unit=bookings&by=bookedBy&consultationOnly=true&operatorsOnly=true&rank=true` |

`operatorsOnly=true` es obligatorio para que el ranking dé lo mismo que hoy. Sin él cuentan también las citas que otras
personas (la recepción) agendaron desde una llamada.

- «Hoy» y «Nuevo» llevan los mismos filtros de la página: `line`, `handledBy` y `pbx`. `pbx` es solo de `unit=calls`: con
  `unit=bookings` da 400.
- El nombre de la línea sale de `GET callcenter/channels` (`labelKey`).
- `by=hour` no trae las horas sin llamadas: el FE rellena de 0 a 23. La hora pico es la fila mayor.
- Consultas de seguimiento = `bookings - newBookings` (igual con `arrived` y `attended`).
- En «mis consultas» (`showRanking={false}`), quien tiene `callcenter.read` sin `callcenter.missed.assign` recibiría las de
  todos: el FE manda `staffIds=<su staff id>`.
- `window` no viene: la página ya manda siempre `from` y `to`.

### Tres peticiones, no una por fila de la tabla

Cada petición vuelve a leer todas las llamadas del rango, y la página se refresca con cada llamada. Medido con un mes de
llamadas: una petición 0,2 s; tres a la vez 0,6 s; cinco a la vez 0,95 s y más memoria (`cmr-be/docs/plans/call-analytics-2b-gaps.md`).
La tabla de arriba dice de dónde sale cada número; se piden así, todas con `direction=in,out,internal&limit=2000` y los filtros
de la página:

| Petición | Da |
|---|---|
| `by=direction,line,handledBy` | totales por dirección, tarjetas por línea, por quién atendió |
| `by=hour,direction,outcome` | por hora (`in`), hora pico, perdidas por hora, resultados de Marypili |
| `by=operator,direction` | por persona (sumando sus direcciones) y sus perdidas (`in`) |

- En las dos primeras cada llamada está en UNA fila: `calls`, `answered` y `missed` se suman (probado en el BE).
- En la tercera se suman solo las filas de la MISMA persona. Nunca personas distintas: una llamada transferida está en varias.
- Las tasas no se suman ni se promedian: `answered / calls`, y «—» si `calls` es menor que `minCallsForRate`. La duración media se
  pesa por `answered` (puede variar 1 s respecto a hoy, por redondeo).
- La suma va en una función pura en `lib/comunicaciones/`, con su test.
- Ordenar personas: solo con `callcenter.missed.assign`. Sin él, por nombre, también después de sumar.
- Las consultas agendadas son otra petición, de otro panel.

Lo que desaparece: la extensión (las llamadas sin persona conocida llegan en una sola fila) y `firstCallAt` / `lastCallAt`
(la pantalla no los pinta).

## API

`GET /api/v2/statistics/calls`

| Parámetro | Valor |
|---|---|
| `from`, `to` | `YYYY-MM-DD`, incluidos. `unit=calls`: día de la llamada, máx. 93 días. `unit=bookings`: día de la visita, máx. 366 |
| `unit` | `calls` (por defecto) o `bookings` |
| `by` | 1 a 3, separados por coma |
| `direction`, `line`, `channel`, `handledBy`, `staffIds`, `links`, `centerIds` | listas separadas por coma |
| `consultationOnly`, `operatorsOnly`, `rank` | `true` / `false` |
| `sort` | una medida de la unidad |
| `limit` | 200 por defecto, máx. 2000 |

- Cortes de `calls`: `day, month, weekday, hour, direction, line, channel, handledBy, outcome, operator, link, patient`.
- Cortes de `bookings`: los nueve primeros (de la llamada; `null` si la cita no salió de una) más
  `bookedBy, link, clinic, doctor, appointmentType, visitType, status, patient`.
- En `unit=calls`, los filtros de citas limitan qué citas se cuentan, nunca qué llamadas. `centerIds` también.

```ts
type CallsReport<M> = {
  from: string; to: string; unit: "calls" | "bookings"; by: string[];
  minCallsForRate: number;
  rows: ({ group: Record<string, string | null>; labels: Record<string, string | null>; rank?: number | null } & M)[];
  total: { group: {} } & M;
  truncated: number;            // filas que no caben en `limit`
};
type CallMeasures = {
  calls: number; answered: number; missed: number; byAssistant: number; avgTalkSeconds: number;
  answerRate: number | null;    // %, un decimal; null con pocos casos → «—»
  withBooking: number; bookings: number; arrived: number; attended: number;
  bookingRate: number | null;   // de las contestadas
  arrivalRate: number | null;   // de las citas
};
type BookingMeasures = {
  bookings: number; arrived: number; attended: number; noShows: number; cancelled: number; scheduled: number;
  unrecorded: number;           // cita pasada que nadie marcó
  patients: number; newPatients: number;                          // personas distintas
  newBookings: number; newArrived: number; newAttended: number;   // primeras visitas
};
```

`arrived` = el paciente vino. `attended` = se le atendió. Son palabras distintas en la pantalla.
`weekday`: `1` lunes … `7` domingo. `hour`: texto de dos cifras, hora del centro.

## Acceso (lo decide el BE; el FE nunca mira el rol)

- Con `callcenter.missed.assign`, llegan todas las filas y las citas de todos los centros, tenga o no `callcenter.read`.
- Con solo `callcenter.missed.work`, llegan únicamente sus filas.
- `rank`, y `sort` con un corte por persona, dan 403 sin `callcenter.missed.assign`: el FE solo los pide si la persona
  tiene ese permiso. Sin él las personas llegan por nombre.
- Con `callcenter.read` y sin `callcenter.missed.assign`, pedir solo centros donde no lo tiene da 403.

## Errores (400 salvo el último): `labelKey` → texto

| labelKey | Cuándo |
|---|---|
| `callcenter.range_too_long` | rango al revés, día que no existe o demasiado largo |
| `statistics.calls_cut_of_other_unit` / `statistics.calls_measure_of_other_unit` | error de programación |
| `statistics.calls_filter_of_other_unit` | error de programación: `pbx` con `unit=bookings` |
| `statistics.repeated_cut` / `statistics.rank_needs_person` | error de programación |
| `callcenter.ranking_not_allowed` (403) | pidió ordenar personas sin permiso |

## Lo que hay que avisar en la pantalla

- **Por operadora los números no serán los de antes.** Una llamada transferida cuenta para cada persona que contestó, así
  que la suma de las filas puede pasar del total. Una nota corta bajo la tabla, y el total sale de `total`, nunca de sumar.
- `truncated > 0`: decir que hay más filas.
- La fila sin persona conocida (`group` nulo) llega con `rank: null`: se pinta «—», nunca como un puesto.

## Pruebas del PR FE

- Totales de la pantalla iguales a los de hoy para el mismo rango (entrantes, salientes, internas), con el filtro `pbx` de la página.
- Ranking igual al de hoy con `operatorsOnly=true`.
- Una operadora ve solo su fila y no se pide `rank`.
- Tasa `null` se pinta «—», nunca 0 %.
