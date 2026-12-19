# Handoff BE: solo cuentan las operadoras del call center

> **CERRADO** por cmr-be PR #930 (18-dic-2026, verificado en prod por el BE): `consultation-bookings` cuenta solo al personal con la FUNCIÓN de operadora del call center (dato de la ficha). El canal del FE no cambia.

**Origen:** el dueño, 18-dic-2026. En `/scheduling/booked`, Laesi Martínez Delgado sale contada como
operadora del call center. Ella es de atención al paciente (recepción): no debe aparecer en los conteos
ni en el ranking del call center.

## Causa (verificada en el código)

- `consultation-bookings.service.ts` cuenta como operadora a **cualquiera** que haya creado una cita
  con `channel = 'callcenter'` (`created_by_staff_id`). No mira el permiso ni el rol de esa persona.
- En el FE, la pantalla de agendar marca **toda** cita nueva con canal `callcenter`, la cree quien la
  cree: `booking-calendar.tsx:278`, `patient-rail.tsx:327`, `dia-view.tsx:285` y
  `service-booking-form.tsx:81`. Por eso una recepcionista que agenda desde ahí acaba en el conteo.

## Lo que se pide al BE

1. En `consultation-bookings` (y en cualquier otro conteo o ranking por operadora del call center),
   contar solo a quien **es** operadora: tiene `callcenter.missed.work` en su acceso efectivo. Que sea
   dato (el permiso), no una lista de nombres.
2. Si el BE prefiere que el FE mande otro canal cuando agenda alguien que no es operadora, decirlo con
   el contrato exacto. El FE no lo cambia por su cuenta: el canal `callcenter` también decide que la
   cita nace sin confirmar (`lib/lifecycle/confirm-on-create.ts`), y cambiarlo altera el flujo de
   recepción.

## Supuesto (no verificado)

- No he visto el acceso de Laesi. Que no tenga `callcenter.missed.work` es una suposición. Si lo tiene,
  el arreglo es quitárselo, no tocar el código.
