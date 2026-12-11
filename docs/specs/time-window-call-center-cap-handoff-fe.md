# Handoff FE — tope de citas del call center en una franja horaria

Fecha: 11-dic-2026. BE: `cmr-be/docs/specs/tope-del-call-center-en-la-franja.md` (amplía las franjas
horarias del recurso, handoff anterior `laser-time-window-rules-handoff.md`).

## Qué pidió el dueño

> «Para el personal del call center: solo pueden agregar 2 citas en la franja de 11:00 a 12:00
> (configurable). Los demás espacios de esa franja los puede agregar todo el equipo de recepción y el
> gerente, en Bayamón.»

El BE ya lo hace: una franja puede tener un **tope** de citas para quien agenda **sin** el permiso
`resources.time_windows.book_beyond_cap`. Recepción y gerencia lo tienen; el call center no. Quién lo
tiene se cambia en la pantalla de roles (es un permiso más, no hay nada que codificar por rol).

Hay **tres** cosas que hacer en el FE.

## 1. Pantalla de franjas: un campo nuevo

En la pantalla donde la gerencia edita las franjas del recurso (la de `laser-time-window-rules-handoff.md`),
un campo numérico más, opcional:

- **Etiqueta:** «Máximo de citas del call center en esta franja»
- **Ayuda:** «Cuando la franja ya tiene esta cantidad de citas, quien no es recepción ni gerencia no
  puede agendar otra. Vacío = sin máximo.»
- **Campo del API:** `limitedBookerCap` (entero `≥ 0`, o `null` = sin tope). Mismo nombre en v1 y v2.
- Vacío en el formulario → mandar `null` (en PUT, `null` quita el tope; si no se manda, no cambia).

Lo devuelve `GET /api/v2/resources/time-windows` en cada franja:

```json
{
  "id": "…", "clinicId": "…", "resourceId": "…",
  "name": "Almuerzo de técnicos", "weekdays": null,
  "startsAt": "11:00", "endsAt": "12:00",
  "capacity": 5, "maxAreasPerPatient": 3, "reservedForNewPatients": 2,
  "limitedBookerCap": null,
  "active": true, "createdAt": "…", "updatedAt": "…"
}
```

Guardar:

```
POST /api/v2/resources/time-windows      { …, "limitedBookerCap": 2 }
PUT  /api/v2/resources/time-windows/:id  { "limitedBookerCap": 2 }      // o null para quitarlo
```

Errores de validación: 400 `VALIDATION_ERROR` si no es entero `≥ 0`.

## 2. Al agendar: el rechazo

Cuando alguien sin el permiso agenda (sesión suelta, varias sesiones, reagendar, tren, serie del
tren) a una hora de la franja que ya tiene su tope, el BE responde **HTTP 409** y **no guarda nada**:

```json
{
  "error": {
    "code": "THERAPY_WINDOW_BOOKER_CAP_REACHED",
    "labelKey": "therapies.windowBookerCapReached",
    "message": "The «Almuerzo de técnicos» window (11:00–12:00) already has 2 bookings, the most that can be booked without the resources.time_windows.book_beyond_cap permission. Nothing was booked: ask reception or a manager to book it.",
    "date": "2026-12-14",
    "time": "11:00",
    "window": { "id": "…", "name": "Almuerzo de técnicos", "startsAt": "11:00", "endsAt": "12:00" },
    "cap": 2,
    "booked": 2,
    "permission": "resources.time_windows.book_beyond_cap"
  },
  "meta": { "…": "…" }
}
```

Las claves de este error son iguales en v1 y v2 (los errores no pasan por el traductor de v2).

Qué mostrar (toast de error, no de aviso), con la clave i18n `therapies.windowBookerCapReached`:

> «La franja {window.name} ({window.startsAt}–{window.endsAt}) ya tiene {booked} citas, el máximo que
> puede agendar el call center. Pídele a recepción o a la gerencia que la agende.»

Si `window.name` viene `null`, omitirlo: «La franja de {startsAt} a {endsAt} ya tiene…».

Es una salida, no un callejón: la cita la puede poner recepción o la gerencia. No ofrecer «agendar
igual» (el BE lo rechaza siempre para quien no tiene el permiso).

- En **«agendar varias»** (`book-multiple`) un día rechazado por el tope **se salta** y llega como
  aviso en `meta.advertencias`: `{ code: "BOOKING_DAY_SKIPPED", labelKey: "therapies.windowBookerCapReached", servicioId, fecha }`.
  Mostrarlo como el resto de días saltados.
- En el **tren** (`book-train`) es todo o nada: si una pierna cae en el tope, no se agenda ninguna y
  llega el 409 de arriba.

## 3. La rejilla de disponibilidad

`GET /api/v2/resources/availability` (y la tool MCP `therapy_availability`) ya contestan **según
quién pregunta**. Para alguien sin el permiso, la hora de una franja con el tope alcanzado sale:

```json
{ "time": "11:00", "fits": false, "freeStations": 0,
  "reasonKey": "therapies.windowBookerCapReached",
  "reasonKeys": ["therapies.windowBookerCapReached", "…otros motivos de esa hora…"],
  "selectable": false }
```

Con `selectable: false` la hora no se puede elegir (como cualquier regla que bloquea). Mostrar el
motivo con la misma clave i18n: «Franja llena para el call center: pídela a recepción o a la
gerencia». Recepción y gerencia ven esa hora como siempre.

## Claves i18n nuevas

| Clave | es |
|---|---|
| `therapies.windowBookerCapReached` | «La franja ya tiene el máximo de citas que puede agendar el call center. Pídele a recepción o a la gerencia que la agende.» |

## Lo que NO cambia todavía (dicho)

- El **tren del paciente** (`POST /resources/patient-train`), la serie del tren y el rango por día
  no marcan el tope: la hora puede salir ofrecida y al agendar llega el 409. Es un pendiente del BE.

## Verificación

- Los nombres de campo salen del código del BE (`resource-time-window.entity.ts`,
  `session-booking-checks.ts`) y de sus pruebas. **Comprobar contra producción** con un
  `GET /api/v2/resources/time-windows` después del despliegue: ahí debe aparecer `limitedBookerCap`
  en cada franja (con `null` hasta que la gerencia ponga el tope de Bayamón).
