# Handoff BE → FE: comparar y cambiar el motor de disponibilidad de terapias

Rama BE: `feat/therapy-availability-compare` (cmr-be, PR en draft). Plan BE:
`cmr-be/docs/plans/therapy-availability-model-3-compare.md`. Spec del modelo:
`cmr-be/docs/specs/therapy-availability-model.md`.

## Qué cambia en una frase

Cada centro tiene un **motor de disponibilidad** de terapias: `old` (recursos y líneas, el de hoy) o
`new` (pools de puestos y recetas). **Todo centro empieza en `old` y ahí no cambia ninguna respuesta.**
Antes de pasar un centro a `new`, un admin lanza una **comparación** de los dos motores sobre las citas
reales y la lee. El FE necesita: (1) una pantalla para ver y cambiar el motor, (2) la pantalla de
comparación, (3) un par de etiquetas y avisos nuevos en la rejilla.

## Permisos

| Clave | Qué abre | Rol |
|---|---|---|
| `resources.engine.compare` | lanzar y leer comparaciones | ninguno (se da a mano) |
| `resources.engine.switch` | cambiar el motor de un centro | ninguno (se da a mano) |

Leer qué motor tiene cada centro pide solo `resources.read`. Entrar en `resources` NO abre las dos
claves nuevas. Mostrar la pantalla solo a quien tenga alguna de las dos.

## Endpoints (v2; v1 = `/api/v1/recursos/motor`, `comparaciones`, `diferencias`)

| Método y ruta | Permiso | Respuesta |
|---|---|---|
| `GET /resources/engine?centerIds=` | `resources.read` | `{ centerId, engine: 'old' \| 'new' }[]`, solo centros activos |
| `PUT /resources/engine/:centerId` `{ engine }` | `resources.engine.switch` en ESE centro | el nuevo `{ centerId, engine }`; 403 si no tiene el permiso en ese centro; 404 centro desconocido |
| `POST /resources/engine/comparisons` `{ centerIds?, days? }` | `resources.engine.compare` en cada centro | **202** con las corridas creadas (`status: 'running'`); el trabajo sigue en segundo plano. 409 `COMPARISON_RUNNING` (labelKey `resources.comparison.running`) si el centro ya tiene una en marcha. `days` 1–14, por defecto 14. Sin `centerIds` = centro de la sesión |
| `GET /resources/engine/comparisons?centerIds=` | `resources.engine.compare` | corridas, la más nueva primero |
| `GET /resources/engine/comparisons/:id` | `resources.engine.compare` | el reporte (abajo). 404 si la corrida es de un centro que no lee |
| `GET /resources/engine/comparisons/:id/differences` | `resources.engine.compare` | página `{ data, total, page, limit }` |

### El cambio de motor y el 428

- Pasar a `old` nunca pregunta y es inmediato.
- Pasar a `new` responde **428 `ACTION_REQUIRES_CONFIRMATION`** con `params`:
  `{ centerId, latestRunId, surprises }`.
  - `latestRunId`: la última comparación del centro, `null` si nunca corrió.
  - `surprises`: cuántas sorpresas dio; `null` si nunca corrió **o si la última corrida no está
    `done`** (una corrida en marcha no puede decir «0»).
- El diálogo debe decir esas cifras (p. ej. «La última comparación dio 3 sorpresas. ¿Pasar a nuevo?»,
  o «Nunca se comparó» con `null`) y enlazar a la corrida. Se repite el PUT con la cabecera
  `X-Confirm-Action: resources.engine.switch`. Es el mismo patrón 428 que ya usa el FE.
- El motor SOLO se cambia por este PUT. El panel de configuración genérico
  (`/preferences/...`) ya no puede escribir `agenda.availabilityEngine`: si lo manda, se ignora.
- En el panel de configuración aparece una fila nueva: `labelKey`
  `configuracion.panel.agenda_availability_engine`, `tipo: 'otro'`, `valor` = `'old' | 'new'`,
  `metodo: 'PUT'`, `ruta: 'resources/engine/:id'`. Debe abrir el flujo de arriba, no un interruptor
  suelto.

### La corrida

`{ id, clinicId, fromDate, toDate, status, startedAt, finishedAt, startedBy, services, startsJudged,
differences, expected, surprises, error }`

`status`: `running` | `done` | `failed` | `interrupted`. Una corrida `running` desde hace más de 60
min se muestra `interrupted` y no impide lanzar otra. Se guardan las 5 últimas de cada centro. Mientras
haya una `running`, refrescar la lista cada pocos segundos (una de 14 días tarda ~1–2 s hoy).

### El reporte (`GET …/comparisons/:id`)

```
{ run,
  totals: { differences, expected, surprises, withWarnings },
  groups: [{ expectedKind (null = sorpresa), decidedBy, count,
             services: [{ serviceId, serviceSlug, count }], samples (5 como mucho) }],
  notExercised: ['patient'] }
```

Los grupos vienen **con las sorpresas primero**. Lo que importa al dueño son las sorpresas: las
esperadas (a)–(i) son diferencias que el modelo nuevo da a propósito. `notExercised: ['patient']`
significa que la comparación no prueba el chequeo del paciente (no hay paciente en la corrida): decirlo
en la pantalla.

`decidedBy`: `pool` | `team` | `patient` | `window` | `maxPerPatient` | `time` | … (quién decidió
la diferencia; cuando los dos rechazan, manda la razón del motor nuevo).

### Diferencias (`GET …/differences`)

Filtros: `expectedKind` (`a`…`i`, o `surprise` = sin tipo), `decidedBy`, `serviceId`; `page`,
`limit` (por defecto 50, **máximo 200**). Cada fila trae lo que dijo cada motor, la hora, el servicio y
`warnings` (los `EngineWarning` de abajo).

Tipos esperados (textos para la pantalla, en español):

| Tipo | Qué es |
|---|---|
| a | el nuevo deja más: el viejo decía «sin personal», pero la receta deja que una persona atienda a varios pacientes a la vez |
| b | el nuevo dice «sin personal» donde el viejo cabía: la receta pide a una persona concreta (con nombre) |
| c | el nuevo deja más en el pool: un paciente tiene 2 o más sesiones en ese pool a esa hora (cuentan una vez) |
| d | el nuevo es más estricto: el servicio viejo tenía líneas con minutos distintos |
| e | el viejo rechazaba por «máximo por paciente», una regla que el nuevo no tiene |
| f | el nuevo es más estricto: la receta pide 2 o más cosas a la vez |
| g | los dos rechazan, con razones distintas: el servicio viejo tenía 2 o más líneas |
| h | un tramo unido más largo que su parada alarga la cadena (solo trenes) |
| i | el pool de un tramo escalonado se cuenta desde su escalón (solo trenes) |
| sorpresa | nada lo explica: es lo que hay que mirar y arreglar en los datos antes de cambiar |

El reporte trae muestras de cada grupo: el tipo es una ayuda para ordenar, no una prueba.

La comparación **no** juzga trenes, así que nunca produce (h) ni (i): están para que el FE tenga el
texto si un día aparecen.

## Cambios en las respuestas de siempre, SOLO en un centro en `new`

En un centro `old` nada de esto pasa.

- **`engineWarnings`** (nuevo, opcional) en la disponibilidad de un día
  (`DayAvailability.engineWarnings`): lo que el motor nuevo no puede comprobar para ese servicio.
  `{ warning: 'whoAttendsNotDecided' | 'needNotCheckable', functions?: string[] }`. Mostrarlo como
  aviso suave sobre la rejilla («Este servicio no tiene decidido quién lo atiende», «Nadie tiene la
  función X»). Solo viene cuando hay algo.
- **R6**: un hueco rechazado no lleva `resourceId` (una receta es un solo juez). El FE ya trata
  `resourceId` null (`therapy-day-scheduler.tsx`, `therapy-train-grid.tsx`): solo comprobar que el
  texto del motivo se lee bien sin nombre de recurso.
- **R10**: el `resourceSlug` de un bloque de agenda del personal (`PatientDayStaffBlock`) es el
  **slug del servicio** (`empower`), no el del recurso (`empower_doctor`). Si el FE busca etiquetas por
  slug de recurso, en `new` fallará: caer al nombre del servicio.
- Un tren cuyas terapias caerían en motores distintos (solo pasa a un admin sin centro mezclando
  centros) se rechaza con 400 `THERAPY_TRAIN_ONE_CENTER`, `labelKey: 'therapies.trainOneCenter'`, que
  el FE ya traduce. Un tren usa el motor de su **primer** servicio: en `new`, un tramo sin receta sale
  como «sin configurar».
- La foto de capacidad (`capacity:snapshot`) sigue leyendo siempre el motor viejo.

## Etiquetas nuevas (`messages/es.json` y `en.json`)

| labelKey | Sugerencia es |
|---|---|
| `agenda.rule.patientOverlap` | «El paciente ya tiene otra terapia a esa hora» (regla nueva; avisa, no bloquea, por defecto) |
| `resources.comparison.running` | «Ya hay una comparación en marcha en este centro» |
| `configuracion.panel.agenda_availability_engine` | «Motor de disponibilidad de terapias» |

Valores del motor para mostrar: `old` = «Actual (recursos)», `new` = «Nuevo (recetas)». Que el dueño
decida el texto.

## Qué NO hace falta

- No hay cambio en el sobre de respuesta, ni en la autenticación, ni en las rutas de siempre.
- La pantalla no tiene que calcular nada: el reporte ya viene agrupado y ordenado.
