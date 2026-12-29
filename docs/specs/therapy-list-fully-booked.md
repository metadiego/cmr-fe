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
cabecera se marca con «misma fecha» y cada fila conserva su estado.

**Cancelar desde la lista.** Cada cita cuyo paciente no ha llegado lleva una ✕ que cancela solo esa cita: pide el
motivo (obligatorio en el BE) y confirma. Mismos permisos que en Citas, comprobados en el centro de la cita. La
sesión vuelve a quedar por agendar y el mostrador se refresca. Con el paciente ya presente no sale: eso es «no
atendida», en el menú de su fila.

## «Imprimir citas»: vista previa de la hoja (dueño, 29-dic-2026)

Abre la hoja carta tal como sale de la impresora (el mismo documento, no una lista aparte), con «Imprimir»,
«Enviar por SMS» y «Cerrar»; desde la ventana de impresión del navegador se guarda como PDF. Vale también para
«Imprimir citas» de Citas. Tras agendar o mover sigue la confirmación, ahora agrupada por día. La hoja conserva
su regla del 5-dic-2026: los servicios de un día van bajo una sola hora, la primera; desde el 29-dic-2026, cada uno
en su renglón (antes separados por comas).

**Diseño de la hoja (dueño, 29-dic-2026).** Título grande, paciente debajo, un encabezado por mes y cada día con su
número grande, el día de la semana y el mes. Va en letra grande mientras quepa en una página; si no, compacta; y si
tampoco, en dos columnas. Solo blanco y negro. El teléfono del centro sale con formato.

## Las fechas por agendar: una tarjeta por día (dueño, 29-dic-2026)

Cada fecha es su tarjeta: arriba el día, la hora y su estado; debajo una fila por terapia con su horario en una
línea, el nombre, sus notas en renglón propio y los minutos. Nada se corta con puntos suspensivos. Con una sola
fecha no se repite «Todas libres» (la tarjeta ya dice «libre») ni sale el número.

## Lo agendado y lo nuevo, separados; las áreas, con nombre (dueño, 29-dic-2026)

«Ya agendadas» es un bloque propio con fondo, icono y cuántas hay; debajo empieza el paso 2, «Agendar nuevas citas».
En la visita, el número de una terapia por área lleva su rótulo, «Áreas del cuerpo», y los minutos dicen el total
(«10 min por área · 20 min en total»): junto a «Quedan 6 de 12» se leía como sesiones. Sin tocarlo muestra las áreas
con las que el BE planeó la visita.
