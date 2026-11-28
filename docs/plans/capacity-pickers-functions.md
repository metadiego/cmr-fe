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
