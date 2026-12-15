# Handoff BE → FE: franjas horarias del recurso (láser Bayamón)

Fecha: 9-dic-2026.
Spec del BE: `cmr-be/docs/specs/franjas-horarias-del-recurso.md`.
PR del BE: rama `feat/laser-time-window-rules`.

## Qué pidió la gerencia

Láser de Bayamón:

- **11:00–12:00.** Dos técnicos están de almuerzo, así que solo operan 3 cuartos para pacientes de
  terapia, con un **máximo de 3 áreas** por paciente. Hay **2 espacios reservados** para pacientes
  nuevos que acaban de comprar.
- **16:00.** Solo **2 pacientes**, con un **máximo de 5 áreas** por paciente.

La gerencia quiere administrarlo con una pantalla **simple e intuitiva**. Pasarse **avisa, no
bloquea**, salvo que el centro decida que bloquee.

## Lo que el BE ya sirve

Todo en `/api/v1` y `/api/v2`. Los campos se llaman igual en las dos (inglés). La respuesta va en el
sobre de siempre `{ data, meta }`.

### CRUD de franjas

Permisos:

- `GET` pide `resources.read`;
- `POST`, `PUT` y `DELETE` piden `resources.config`.

Todas aceptan `centerIds` opcional (separados por coma en la query).

| Acción | Llamada |
|---|---|
| Listar | `GET /resources/time-windows?resourceId=<uuid>&includeInactive=false` |
| Crear | `POST /resources/time-windows` |
| Editar | `PUT /resources/time-windows/:id` (solo lo que se manda; `null` quita un límite) |
| Retirar | `DELETE /resources/time-windows/:id` (pone `active:false`, no borra) |

Una franja (lo que devuelven las cuatro):

```json
{
  "id": "uuid",
  "clinicId": "uuid",
  "resourceId": "uuid",
  "name": "Almuerzo de técnicos",
  "weekdays": null,
  "startsAt": "11:00",
  "endsAt": "12:00",
  "capacity": 5,
  "maxAreasPerPatient": 3,
  "reservedForNewPatients": 2,
  "active": true,
  "createdAt": "…",
  "updatedAt": "…"
}
```

Qué significa cada campo:

- `weekdays`: días ISO (1 = lunes … 7 = domingo). `null` = todos los días.
- `startsAt` / `endsAt`: `HH:mm`. El fin queda **excluido**: «11:00–12:00» es la hora de las 11.
- `capacity`: puestos que operan en la franja, **nuevos incluidos**. `null` = los del recurso. Nunca
  suma cuartos.
- `maxAreasPerPatient`: máximo de áreas de un paciente que **empieza** en la franja. `null` = sin
  máximo.
- `reservedForNewPatients`: de esos puestos, cuántos solo puede tomar un paciente **nuevo**.
  - Nuevo = sin sesión de ese servicio atendida antes de ese día, en el centro.
  - Esto es un supuesto, pendiente de que lo confirme el dueño.

Errores (400 `VALIDATION_ERROR`, con `labelKey`):

- `resources.timeWindow.badRange`: el fin no es posterior al inicio.
- `resources.timeWindow.reservedOverCapacity`: se reservan más puestos que los que hay. Trae
  `reservedForNewPatients` y `stations`.
- 404 `ENTITY_NOT_FOUND`: el recurso o la franja no se ven desde los centros del usuario.

### Reglas nuevas en el catálogo de bloqueo

`GET/PUT /agenda/rules/:centerId` ya trae las nuevas. No hay endpoint nuevo: la pantalla
`components/configuracion/agenda-rules-admin.tsx` las pinta sola con su `labelKey`.

| `key` | `labelKey` | Motivo en la rejilla (`reasonKey`) | Por defecto |
|---|---|---|---|
| `windowCapacity` | `agenda.rule.windowCapacity` | `therapies.windowFull` | avisa |
| `windowMaxAreas` | `agenda.rule.windowMaxAreas` | `therapies.overWindowMaxAreas` | avisa |
| `reservedForNewPatients` | `agenda.rule.reservedForNewPatients` | `therapies.reservedForNewPatients` | avisa |

### Dónde aparecen los motivos (sin cambios de contrato)

- **Rejilla** `GET /resources/availability` y **tren** `POST /resources/patient-train`: la hora sale
  con `fits:false`, `reasonKey` / `reasonKeys` nuevos y `selectable:true` (avisa).
  - Con `patientId`, el BE sabe si el paciente es nuevo.
  - Sin `patientId`, los puestos reservados salen como ocupados (marcados y seleccionables).
- **Al agendar** (sesión suelta, varias, reagendar): `meta.advertencias` trae
  `{ code: "BOOKING_RULE_BROKEN", rule: "windowMaxAreas", labelKey: "therapies.overWindowMaxAreas", fecha, hora, servicioId }`.
  - Si el centro la puso a bloquear: 409 `THERAPY_SLOT_FULL` con ese `labelKey`.
- **Tren**: `THERAPY_TRAIN_OVERBOOKED` con `rule` y `reasonKeys`, como siempre.

## Lo que tiene que hacer el FE

### 1. Pantalla: pestaña «Franjas horarias» en la configuración de recursos

Va dentro de `components/configuracion/resources-config.tsx`, la pantalla viva de recursos. No es una
pantalla aparte.

- **Un recurso a la vez.** Selector de recurso arriba (por defecto el primero con `kind` room, p. ej.
  `laser_rooms`).
- **Línea del día.** Una barra horizontal con el día del centro (apertura → cierre) y las franjas
  pintadas como bloques sobre ella. Se ve de un vistazo «11–12» y «16–17». Al hacer clic en un bloque
  se abre su edición.
- **Tabla debajo**, una fila por franja:
  - nombre;
  - días (chips L M X J V S D; «Todos» si `weekdays` es `null`);
  - horario `11:00–12:00`;
  - puestos («3 + 2 nuevos» cuando `reservedForNewPatients > 0`: `capacity − reserved` para
    terapia + `reserved` para nuevos);
  - máx. áreas;
  - activa (interruptor).
- **Crear / editar en un panel lateral** (sheet), con:
  - nombre;
  - días (chips toggle; ninguno = todos);
  - inicio y fin (selects de media hora del día del centro);
  - «Puestos en total en esta franja» (número; vacío = los del recurso, mostrar cuántos son);
  - «De esos, reservados para pacientes nuevos» (número; validar en vivo que no pase de los puestos);
  - «Máximo de áreas por paciente» (número; vacío = sin máximo).
  - Abajo, una frase en lenguaje llano que resume la regla, p. ej. «De 11:00 a 12:00, 5 cuartos: 3
    para terapia (máx. 3 áreas) y 2 guardados para pacientes nuevos».
- **Retirar**: botón con confirmación → `DELETE` (pasa a inactiva). Un filtro «ver retiradas» usa
  `includeInactive=true`.
- **Permisos**:
  - editar solo con `resources.config` (los botones se ocultan sin él);
  - ver con `resources.read`.
- **Pantalla completa.** La línea del día ocupa todo el ancho y la tabla usa el alto disponible.
- Mantener el estilo de la pantalla de recursos actual.

### 2. Rejilla y agendado

Traducir los motivos nuevos. La rejilla ya pinta `reasonKey` y `selectable`: no hace falta otra
lógica.

### 3. i18n (`messages/es.json` y `messages/en.json`)

| Clave | es | en |
|---|---|---|
| `therapies.windowFull` | Franja llena: en esta hora operan menos puestos | Time window full: fewer stations operate at this hour |
| `therapies.reservedForNewPatients` | Puesto reservado para pacientes nuevos | Station held for new patients |
| `therapies.overWindowMaxAreas` | Pasa del máximo de áreas de esta franja | Over this time window's max areas |
| `agenda.rule.windowCapacity` | Capacidad de la franja horaria | Time-window capacity |
| `agenda.rule.windowMaxAreas` | Máximo de áreas por paciente en la franja | Max areas per patient in the window |
| `agenda.rule.reservedForNewPatients` | Puestos reservados para pacientes nuevos | Stations held for new patients |
| `resources.timeWindow.badRange` | La franja debe terminar después de empezar | The window must end after it starts |
| `resources.timeWindow.reservedOverCapacity` | No se pueden reservar más puestos de los que hay | Cannot hold more stations than there are |

## Cargar Bayamón (lo hace la gerencia desde la pantalla, o por API)

Necesita el `id` del recurso `laser_rooms` de Bayamón: `GET /resources` con `X-Tenant-ID` de Bayamón.

```http
POST /api/v2/resources/time-windows
{ "resourceId": "<laser_rooms Bayamón>", "name": "Almuerzo de técnicos",
  "startsAt": "11:00", "endsAt": "12:00", "capacity": 5,
  "maxAreasPerPatient": 3, "reservedForNewPatients": 2 }

POST /api/v2/resources/time-windows
{ "resourceId": "<laser_rooms Bayamón>", "name": "Última hora",
  "startsAt": "16:00", "endsAt": "17:00", "capacity": 2, "maxAreasPerPatient": 5 }
```

## Verificación pendiente

Los nombres de campo de este documento salen de la entidad y de las pruebas del BE. No están
comprobados contra una respuesta real de producción, porque todavía no está desplegado.

Tras el despliegue, antes de construir sobre ellos:

1. Repetir un `GET /api/v2/resources/time-windows` real.
2. Contrastar los campos.
