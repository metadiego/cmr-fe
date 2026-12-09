# Handoff BE: bloquear asignar técnico/enfermera antes de «presente» es dato, no código FE

**Origen:** cmr-be-76, 30-nov-2026 — Bayamón #103292, una enfermera se asignó (`sesion.enfermeraId`)
a las 08:02 mientras la fila seguía en «No presente»; el BE ya responde 400
`STAFF_NEEDS_PRESENCE` (ver `frontdesk.staff_needs_presence` en el catálogo FE, ya agregado).

## Lo verificado: el FE YA sabe bloquear esto, sin código nuevo

`components/frontdesk/fila-sesion.tsx` (celda `tipo: "select"`) ya lee
`c.render.requiereEstado` y deshabilita el Select cuando el paso no se cumplió
(`lib/frontdesk/required-state.ts`, `requiredStateMet`). El propio comentario del archivo lo dice
explícito: *"e.g. the laser technician select stays locked until the session is 'presente'"* — es
decir, la columna del técnico de LÁSER YA manda `requiereEstado: "presente"` en su config, y por
eso ya se bloquea ahí.

`requiereEstado: "presente"` cumple EXACTAMENTE la regla pedida: `requiredStateMet` compara el
paso pedido contra el grupo de etapa de la fila en el orden `pendiente(0) < presente(1) <
en_terapia(2) < asistido(3)` — con `"presente"` como requisito, pasa en `presente`, `en_terapia` y
`asistido` (los tres que pediste), y bloquea en `pendiente`/no-presente. No hace falta inventar
nada nuevo.

## Lo que falta: dato del BE, no código

La columna `fd_tecnico`/`fd_enfermera` del board de Bayamón #103292 (el servicio donde ocurrió el
incidente) **no trae `render.requiereEstado: "presente"`** — por eso el Select salió habilitado.
Es exactamente el mismo gap que ya se resolvió para el láser, pero replicado por servicio/board:
cada definición de columna fd_tecnico/fd_enfermera necesita ese mismo `render.requiereEstado` en su
config (board_statuses / board column definitions), no solo la del láser.

## Pedido

Agregar `requiereEstado: "presente"` a `render` de toda columna `fd_tecnico`/`fd_enfermera` que no
lo tenga ya, en todos los servicios/boards — no solo Bayamón ni solo este servicio. El FE no
necesita ningún cambio: ya lo honra en cuanto el dato llegue.
