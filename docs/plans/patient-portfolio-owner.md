# Plan FE: un dueño por paciente (cmr-be #744)

Spec: `docs/specs/patient-portfolio-owner.md` (handoff del BE). El BE está en producción desde el 28-nov-2026.

## El PR

1. **Las sesiones agendadas desde el call center reclaman al paciente sin dueño.** El BE solo reclama si la
   reserva llega por un canal de reclamo del centro (por defecto `callcenter` y `webhook`); una sesión sin
   `channel` cuenta como frontdesk y no reclama. Hoy las citas médicas ya mandan el canal (el calendario de
   agendar y la vista día pasan `canal="callcenter"`; el tablero del frontdesk, `canal="frontdesk"`); las
   sesiones de servicio no mandaban nada.
   - `lib/api/frontdesk.ts`: `crearSesion`, `agendarMultiple` y `agendarVariosServicios` aceptan `channel`.
   - **Agendar → Servicios** (`components/appointments-booking/service-booking-form.tsx`, en la pantalla de
     agendar del call center): manda `channel: "callcenter"`, como las citas de esa misma pantalla.
   - **Programar el día** (`TherapyDayScheduler` + `RecurringBookingModal`): una prop `channel`. La ruta
     `/scheduling/therapy-day` (grupo Agendar del menú, junto a la pantalla de agendar) pasa `callcenter`;
     los tableros del frontdesk (`service-board-viewer`, `frontdesk-board`) no pasan nada = frontdesk.
   - El tren (`/sessions/book-train`) no tiene canal en el BE: no reclama (fuera de alcance).
2. **`npm run gen:api` contra producción**: `portfolioOwnerId`, `portfolioOwnerName`, `acquiredByStaffId`,
   `acquiredByName`, los DTO nuevos. Ninguna pantalla leía los campos renombrados (comprobado: `grep` de
   `atendidoPor`/`creadoPorPersonalId`/`creadoPorNombre` en pacientes: 0).
3. **Ficha del paciente** (`app/(app)/patients/[id]/layout.tsx`, la referencia de UI): panel **Dueño** en la
   columna derecha del Resumen, con el nombre o «Sin dueño» y el **historial** (más reciente primero: fecha,
   motivo traducido, de quién a quién, quién lo hizo, nota). Para quien tiene `patients.portfolio.transfer`:
   botón **Cambiar** → diálogo (kit `FormDialog`): personal activo del centro del paciente o «Sin dueño»,
   nota obligatoria (≥ 10). El 428 de confirmación lo resuelve `apiFetch` solo.
   - Lógica pura en `lib/patients/portfolio-owner.ts` con test (qué falta en el diálogo, etiqueta del motivo).
4. i18n en `messages/es.json` y `messages/en.json`: errores (`note_required`, `owner_inactive`, `same_owner`,
   `changed_meanwhile`, `no_center`), motivos, textos del panel y del diálogo.

5. **Agendar cita → «¿Quién llama?» y la tarjeta del paciente**: cada paciente muestra su dueño («Dueño:
   nombre apellido» o «Sin dueño»), de `portfolioOwnerName`, que el BE calcula en la búsqueda y en la ficha
   (nulo si el dueño está inactivo). Pedido del dueño, 28-nov-2026.
6. **Ajuste del centro** (Administración → Centros, botón «Canales que reclaman», `centers.update`): call
   center, hoja del call center, agente IA. Frontdesk no se ofrece (el BE lo rechaza). Lógica en
   `lib/centers/claim-channels.ts` con test.

Todo va en **un solo PR** (dueño, 28-nov-2026).

## Fuera de este PR

- **Mover una cartera entera** desde la pantalla de personal: no se hace por ahora (dueño, 28-nov-2026). El BE
  ya lo ofrece por API y MCP.
- **Programar terapias** (menú Agendar → «Programar terapias», pantalla «Programar el día»): su reserva
  principal va por `book-train`, que en el BE no acepta canal. Hasta que el BE lo acepte, esas reservas no
  reclaman pacientes sin dueño. Cambio pequeño en el BE, luego una línea aquí.
- Deshacer un traspaso masivo: pendiente del BE (dueño, 28-nov: más adelante).
