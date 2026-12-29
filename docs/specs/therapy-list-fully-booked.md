# Terapias con todo agendado: se ven, no se añaden

**Fecha:** 2026-12-29 · BE: `cmr-be/docs/specs/2026-11-23-booking-rules-reads.md` §2 (se despliega primero).

## Qué pasó

Un paciente con 12 sesiones compradas de láser, láser intravenoso y cámara hiperbárica. En
«Programar terapias» solo salía la cámara: las otras dos tenían todas sus sesiones pendientes ya agendadas y
la lista las omitía. Recepción lo reportó como compra perdida. Además decía «Quedan 7 de 7» con 12 compradas:
el `bought` del BE es lo pendiente, y se mostraba como lo comprado.

## Qué se muestra

- Una terapia con sesiones pendientes y todas agendadas sale al final, deshabilitada: «LÁSER · Quedan 6 de 12
  · 6 ya agendadas · Todas agendadas». Sin botón «Añadir».
- «Quedan N de M»: M es lo comprado (`purchased`), N lo comprado menos lo usado. Lo agendado nunca resta.
- La misma regla en Citas («¿Qué agendamos?»): fila deshabilitada, sin buscar su próxima hora libre; las
  flechas y Enter la saltan.
- El tope no cambia: nunca se agenda más de lo comprado.

## Plan

1. `lib/agenda/service-balance.ts`: `bookableBalanceParts` usa `purchased`/`used` del BE.
2. `lib/agenda/booking/pickable-therapies.ts` (nuevo, con pruebas): la lista de «Programar terapias».
3. `lib/agenda/booking/type-list.ts`: `isAllBooked`, y `bookableServicesList` conserva las agendadas.
4. `therapy-picker-list.tsx`, `therapy-visit-panel.tsx`, `type-list-row.tsx`, `type-list-panel.tsx` y textos.

## «Ya agendadas» por día (dueño, 29-dic-2026)

La fecha sale una vez, como cabecera del día (fija al hacer scroll), y debajo sus citas por hora: hora (con el
cambio de fecha y hora de un clic), nombre, estado y acciones. Si el formulario está agendando ese día, la
cabecera se marca con «misma fecha» y cada fila conserva su estado. La hoja impresa no cambia.
