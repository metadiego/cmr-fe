# Plan FE — PR 3: los selectores leen Funciones + Horario

Handoff: `docs/specs/capacity-reads-functions-handoff-be.md` (BE cmr-be #764, en producción desde el
28-nov-2026 21:27 UTC). Este plan cubre su §1; el §2 se revisó contra el código (ver al final).

## Revisión del código (rama `feat/capacity-pickers-functions`, base `origin/main` e768722)

Fuentes de personas que traen el campo nuevo:

| Fuente | Función FE | Campo |
|---|---|---|
| `GET /staff?capacity=medico` | `getMedicos` (`lib/api/personal.ts`) | `worksHere` |
| `GET /staff?capacity=enfermera` | `listPersonal({ capacidad })` en `tablero-acciones.tsx` | `worksHere` |
| `GET /staff/capacity-by/:cap` | `listPersonalPorCapacidad` (`lib/api/personal.ts`), `listMedicos` (`lib/api/facturacion-config.ts`) | `worksHere` |
| `GET /board/options` | `getOpciones` (`lib/api/tablero.ts`, tipo `Opcion`) | `group` |

Selectores que pintan esas listas (todos Radix `Select` salvo uno nativo):

- `components/agenda/cita-modal-fields.tsx` `DoctorField` — el médico de «Agregar cita» / reserva; lo
  usan `CitaModal` desde booking-calendar, patient-rail, dia-view, acciones-paciente-sheet y
  board-appointment-modal.
- `components/citas/cita-actions.tsx` (reprogramar, médico obligatorio).
- `components/clientes/medico-select-field.tsx`.
- `components/clientes/cambio-protocolo-form.tsx`, `components/facturacion/venta-general.tsx`,
  `components/facturacion/invoice-header-dialog.tsx` (`listMedicos`).
- `components/tablero/tablero-acciones.tsx` (enfermera).
- `components/tablero/nueva-cita-modal.tsx` (opciones de tablero `medico`).
- `components/tablero/celda-select.tsx` (celdas select de tablero), `components/frontdesk/fila-sesion.tsx`
  (select editable de la fila), `components/frontdesk/panel-notificar-modal.tsx` (enfermera; opciones
  de la columna o el roster de `tablero-dinamico.tsx`), `components/facturacion/facturas-list-view.tsx`.
- `components/frontdesk/nurse-status-button.tsx` — `<select>` nativo (roster por capacidad).

Solo búsquedas de nombre (no son selectores, no cambian): `ficha-cambio-protocolo.tsx`, el
`getMedicos()` del historial en `cita-actions.tsx`.

Nadie reordena estas listas en el cliente (revisado: ningún `.sort` sobre ellas).

## Diseño: una pieza compartida

1. `lib/pickers/works-here.ts` (puro, con test): `isOthers(x)` (`group === 'others'` o
   `worksHere === false`), `splitHereOthers(items)` → `{ here, others }` cortando en la PRIMERA fila
   «others» sin reordenar (si no hay campo, todo es `here` → sin separador), y `groupOfRow(worksHere)`
   para convertir una fila REST en opción de tablero sin perder la marca.
2. `components/kit/staff-options.tsx`: `StaffSelectItems` (Radix: ítems de arriba, luego
   `SelectSeparator` + `SelectGroup` con `SelectLabel` «Otros con esta función» — el mismo patrón que
   «Otras dosis» en `fila-sesion.tsx`) y `StaffNativeOptions` (`<optgroup>` para el `<select>` nativo).
   Texto por i18n: `common.othersWithFunction` (es/en).
3. Cada selector de la lista de arriba pinta su lista con esa pieza. Tipos: `Opcion.group?`,
   `worksHere?` en `PersonalPorCapacidad`, `MedicoOpcion` y el resultado de `getMedicos`/`listPersonal`.
4. Guardia: `lib/pickers/staff-pickers-scan.test.ts` recorre `components/` y `app/` y falla si un
   archivo mapea una lista de personas (`medicos`, `enfermeras`, `roster`…) directo a `<SelectItem>` /
   `<option>`, o si un archivo que lee una fuente de personas o de opciones de tablero pinta
   `SelectItem`/`option` sin importar el kit (lista de excepciones con motivo, que solo baja).

## §1.2 Aviso en Configuración › Recursos › Consumo

La pantalla (`service-resources-editor.tsx`) hoy lee `GET /resources/services/:id`, que NO trae
`staffWarning`. Se añade `getResourcesConfiguration(centro)` (`GET /resources/configuration`, tipo
`FilaDeConfiguracion` del BE) y el editor busca el aviso de cada línea por servicio + recurso. El aviso
describe lo GUARDADO (depende del cargo de la línea): se muestra solo si la línea en pantalla tiene el
mismo recurso y cargo que la guardada, y la configuración se vuelve a leer tras guardar. Se pinta como
la advertencia ya existente de la línea (`laserWarning`), con texto por `labelKey`
(`resources.noFunctionForService`, `resources.nobodyWithFunction`) y enlace a Configuración › Funciones
o › Personal. La lógica de emparejar (línea ↔ aviso) va en `lib/resources/line-staff-warning.ts` con test.

## TDD

1. Tests de `works-here` y del emparejamiento del aviso (rojos), luego el código.
2. Test de escaneo (rojo con los selectores actuales), luego migrar cada selector.
3. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## §2 revisado (sin trabajo FE)

- `servesInCenters`: solo lo lee `lib/personal/staff-clinics.ts`, que cae al centro de origen con lista
  vacía. Correcto con la semántica nueva.
- `updatePersonalCentros` no tiene llamadas; la ficha no ofrece casillas de centros.
- `listHorarios` y el cupo no cambian de forma.

## Ampliación (dueño, 28-nov): cada selector lista SU función

Pedido del dueño: «scheduling medical shows doctors, nursing shows nurses, operators shows operators». Catálogo
real (cmr-be `src/modules/staff-functions/function-aliases.ts` `TASK_FUNCTIONS`): `doctor`, `nurse`,
`technician`, `front_desk`, `cashier`, `operator`, `billing`, `accounting` (las dos últimas y `operator` son
«cualquier centro»), más una `service-<slug>` por servicio activo. `GET /staff?capacity=` resuelve slugs de
función, palabras viejas y slugs de servicio (`staff-by-function.ts` `resolveFunction`).

Pieza única: `listStaffByFunction(fn | fn[], centros)` en `lib/api/personal.ts` (`fn` tipado,
`lib/pickers/staff-functions.ts`; varias funciones = una fila por persona, como `porCapacidades` del BE). Se
retiran `getMedicos` y `listMedicos`. El test de escaneo falla si una pantalla lee personal de otra forma
(`listPersonal*`, `listPersonalPorCapacidad`…) sin una excepción con motivo.

| Selector (archivo) | Antes | Función | Estado |
|---|---|---|---|
| Médico de «Agregar cita»/reserva (`agenda/cita-modal.tsx` + booking-calendar, patient-rail, dia-view, acciones-paciente-sheet, board-appointment-modal) | `staff?capacity=medico` | `doctor` | hecho |
| Reprogramar (`citas/cita-actions.tsx`) | `capacity=medico` | `doctor` | hecho |
| Médico del paciente (`clientes/medico-select-field.tsx`) | `capacity=medico` | `doctor` | hecho |
| Cambio de protocolo (`cambio-protocolo-form.tsx`, `ficha-cambio-protocolo.tsx`) | `capacity-by/medico` | `doctor` | hecho |
| Médico del POS y de la cabecera de factura (`venta-general.tsx`, `invoice-header-dialog.tsx`) | `capacity-by/medico` | `doctor` | hecho |
| Enfermera de acción de tablero (`tablero/tablero-acciones.tsx`) | `capacity=enfermera` | `nurse` | hecho |
| Estatus de enfermera (`frontdesk/nurse-status-button.tsx`) | `capacity-by/enfermera` | `nurse` | hecho |
| Enfermera que firma la hoja (`format-sheet/sheet-editor.tsx`) | TODO el personal | `nurse` | hecho |
| Puente: médicos externos (`scheduling-bridge-mappings.tsx`) | TODO el personal | `doctor` | hecho |
| Puente: agentes (mismo archivo) | TODO el personal | `front_desk` + `operator` (quien agenda) | hecho |
| «Agendada por» / «Operadora» (`appointments-day/day-screen.tsx`) | ya por función | `front_desk`+`operator` / `operator` | hecho (ya estaba; pasa a la pieza) |
| Dueño de cartera (`clientes/portfolio-owner-dialog.tsx`) | ya por función | `operator` | hecho (ya estaba) |
| Columnas de tablero (`celda-select`, `fila-sesion`, `panel-notificar-modal`, `nueva-cita-modal`, roster de `tablero-dinamico`) | fuente de la columna | la dice la columna (`medicos`/`enfermeras`/`tecnicos`, `personal`+`render.capacidades`) | ya filtrado por el BE |
| Usuario de la lista de facturas (`facturas-list-view`, fuente `usuarios_facturables`) | todos los logins | `front_desk`+`billing`+`cashier` (id de personal) | BE `feat/money-pickers-functions` (spec cmr-be `docs/specs/money-pickers-functions.md`) |
| Vendedor de la factura (`components/facturacion/invoice-seller-dialog.tsx`), cajero de un pago («Cambiar usuario», `reassign-user-dialog` `picker="seller"`) | TODO el personal | `front_desk`+`billing`+`cashier` | hecho (dueño 28-nov) |
| «Atendido por» de la devolución, «Cambiar usuario» de la devolución y de quien la anuló (`picker="refund"`) | TODO el personal | `front_desk`+`billing`+`cashier`+`manager` (función «Gerente», nueva en cmr-be #765; los selectores nunca leen roles de acceso) | hecho (dueño 28-nov) |
| Recurso persona (`resources-config.tsx`) | TODO el personal | cualquiera (genérico a propósito) | se queda |
| Vincular login a ficha (`admin/invite-dialog.tsx`) | TODO el personal | — | se queda |
| Filtro «quién cambió» (`change-log-screen.tsx`) | TODO el personal | — | se queda |
| Sin selector (nombres): `change-log-list`, `en-terapia-sin-asistir-banner`, `panel-secciones-admin`, `column-config-dialog`, lista de Personal | — | — | no aplica |

### Selectores de dinero (dueño, 28-nov)

Listas en `lib/pickers/money-pickers.ts` (`MONEY_PICKERS`), leídas con `listMoneyPickerStaff` (`lib/api/personal.ts`).
Quien tiene hoy el registro sigue en la lista aunque no tenga esas funciones (`withCurrent`, bajo «Otros»), para
que el selector no salga en blanco en una venta antigua. `reassignOptions` respeta las secciones «aquí / otros».

**Regla del dueño:** los selectores listan por función, nunca por rol de acceso. «Gerente» es una función nueva
(`manager`, cmr-be #765 la añade al catálogo; nace sin titulares). Orden: cmr-be #765 antes o a la vez; si este FE
llega antes, la lista `capacity=manager` sale vacía (el BE resuelve una función desconocida como «nadie»), sin error.
