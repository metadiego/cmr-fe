# Handoff FE: no-show de terapias y no confirmar el pasado

**1-dic-2026.** BE: `cmr-be` rama `fix/end-of-day-no-show-and-past-confirm`, spec
`cmr-be/docs/specs/no-show-de-terapias-y-no-confirmar-el-pasado.md`. Decisión del dueño: toda cita a la
que el paciente no viene es `no_show` (también las terapias), y un día que ya pasó no se confirma.

## 1. No confirmar el pasado: casi nada que hacer

- El BE deja de poner `confirm` en `allowedActions` de una fila de un día pasado (médica y terapia).
  La lista del día (`components/appointments-day/day-row-actions.tsx`, `DayConfirmButton`) ya pinta el
  botón desde `allowedActions`: **desaparece solo**.
- Toda pantalla que muestre «Confirmar» por su cuenta (sin `allowedActions`) debe dejar de hacerlo en
  un día pasado, o el clic recibirá 400.
- Nueva etiqueta del error: **`lifecycle.action.pastDate`** (con `{fecha}`), junto a
  `lifecycle.action.futureDate` en `messages/es.json` / `en.json`:
  - es: «Una cita de un día que ya pasó no se puede confirmar ({fecha}).»
  - en: «An appointment of a day that is over cannot be confirmed ({fecha}).»

## 2. Estado `no_show` de terapia

El BE añade el estado viejo de sesión `no_show` → etapas `{ bookingStatus: 'no_show', careStatus: null }`.

- **`lib/lifecycle/stage-groups.ts`** (copia del mapeo del BE):
  - `THERAPY_STATUS_STAGES`: añadir `no_show: () => s("no_show")`.
  - `GROUP_STAGES.therapy.no_show`: `[s("no_show")]` (hoy `[]`).
  - Sus tests (`stage-groups.test.ts`, `stage-labels.test.ts`) con el caso nuevo.
- **Etiqueta y tono**: los mismos que el no-show médico («No se presentó» / «No asistió», ya
  existen en `messages`; tono en `components/kit/status-badge.tsx`, no un color por pantalla). La fila de sesión en el mostrador (`components/patient-desk/`,
  `service-sessions-table.tsx`) y la lista del día deben mostrar el badge, no un estado desconocido.
- **Acción `no_show` en la fila de sesión**: llega en `allowedActions` (fila `booked`/`confirmed`, hoy o
  día pasado, permiso `frontdesk.update`). Puerta: `POST /api/v2/frontdesk/sessions/:id/no-show`
  `{ motivo? }`. Etiqueta `lifecycle.action.no_show` (ya existe).
- **Recuperación el mismo día**: una sesión `no_show` de hoy trae `check_in` en `allowedActions`
  («Presente»), igual que la médica.
- Filtros de lista: `bookingStatus=no_show` ahora es válido en `GET /frontdesk/sessions`.

## 3. Datos (pantalla de administración)

El catálogo de estados del tablero `servicios` (`board_statuses`, CRUD de tableros) no tiene fila
`no_show`. Crearla desde la administración de tableros: clave `no_show`, orden 6, color `#ef4444`,
terminal, no visible en atención (como la médica). El seed (`seed-tableros.ts`) ya la trae para
instalaciones nuevas.

## 4. Qué cambia sin tocar el FE

- Al cierre del día (corte del centro), toda cita o terapia que no llegó pasa a `no_show` **si el
  paciente no vino**. Si el paciente vino (tiene visita ese día) pero no recibió ese servicio, la fila
  queda **no atendida** («Se fue sin ser atendido», ya existe), con su hora de llegada.
- Una sesión `no_show` no descuenta del paquete y vuelve a estar disponible para agendar; sale de los
  paneles de trabajo, cuenta como «perdida» en el número de sesión (x/N) y como no-show en
  estadísticas. Su cupo no cambia (es de hoy o del pasado).
- Los días ya cerrados (30-nov y anteriores) **no** se reescriben.
