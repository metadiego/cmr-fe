# Corregir paquetes del legado desde la ficha del paciente

Pedido del dueño (02-dic-2026, 11:44): recepción corrige los paquetes del legado **desde la ficha**
(`/patients/:id`), sin llamar a nadie. BE: cmr-be #807 (`transferredSessions` en el PATCH).

## Qué hay

- Sección «Paquetes del legado» en la pestaña Resumen de la ficha
  (`components/clientes/legacy-packages-panel.tsx`).
  - Se ve solo con `frontdesk.legacy_packages.correct` en el centro del paciente y si tiene paquetes del legado.
  - Columnas: total, entregadas, transferidas y pendientes (`remaining` del BE).
  - «Corregir» aparece solo si la ventana del centro está abierta **y** el paquete es `correctable`. Ninguna de
    las dos reglas se relaja (confirmado por el BE).
  - Con la ventana cerrada: «La ventana de corrección del centro está cerrada.» Quien tiene
    `frontdesk.legacy_packages.configure` ve el enlace a Configuración → Paquetes del legado.
- El diálogo (`components/clientes/legacy-package-correct-dialog.tsx`) tiene tres números: Total, Entregadas
  y **Transferidas**. Muestra en vivo cuántas quedarían pendientes y pide un motivo obligatorio.
  - El PATCH manda solo lo que cambió.
  - «Cerrar este paquete» deja el total igual a entregadas + transferidas + reembolsadas.
- La lógica pura está en `lib/patients/legacy-package-correction.ts`, con su test.
- El error `legacyPackages.transferredBelowLedger` tiene texto en es/en.

## Historia

El corrector vivía en patient-desk y se quitó el 28-nov (eb2ed095) porque estorbaba el trabajo del día. Se
recupera esa misma pieza, ahora en la ficha, que se abre a propósito. Configuración → Paquetes del legado sigue
siendo solo la ventana por centro.

## Caso real

Martina Vidro Vega (Bayamón 102675), Plaquex `284e32ef…`. El BE la corrige por API; aquí solo se comprueba
que la ficha lo lee bien. No se toca.
