# Handoff FE — Citas de consulta por operadora (llegaron / atendidas, nuevos vs seguimiento)

BE: cmr-be PR #925, en producción desde el 17-dic-2026. Spec BE:
`cmr-be/docs/specs/citas-de-consulta-por-operadora.md`.

## Qué pidió el dueño

De las citas de **consulta médica** que cada operadora del call center agendó **ella misma**: cuántas
se agendaron, cuántos pacientes **llegaron** y cuántos fueron **atendidos**, separando **nuevos**
(primera vez, los más valiosos) de **seguimientos**. Va en los mismos modales del botón «Llamadas
perdidas asignadas», filtrable por fechas:

- **Operadora** (vista «Lista»): solo sus números. **Sin** ranking ni posición, y nada de otras
  operadoras.
- **Gerencia y administradores** (pestaña «Supervisión»): totales arriba y detalle por operadora con
  **ranking** (posición). El ranking solo se muestra aquí.
- Ningún texto de premio ni de concurso en ninguna pantalla.

## Endpoint

`GET /api/v2/callcenter/consultation-bookings?from=YYYY-MM-DD&to=YYYY-MM-DD[&centerIds=a,b]`

- Sin fechas = hoy; `to` por defecto = `from`; máximo 366 días (400 si se pasa).
- `centerIds` opcional (coma): solo citas que terminaron en esos centros.
- Mismos permisos que el botón: `callcenter.missed.assign` (gerencia) o `callcenter.missed.work`
  (operadora). El BE decide qué devuelve: a la operadora solo su fila y `ranked: false`.

### Respuesta REAL (producción, 17-dic-2026, `from=2026-12-01&to=2026-12-17`, con llave admin)

Claves de `data`: `from, to, centerIds, ranked, total, byOperator`.

```json
{
  "from": "2026-12-01",
  "to": "2026-12-17",
  "centerIds": null,
  "ranked": true,
  "total": {
    "booked": 678, "arrived": 289, "attended": 259, "noShow": 157, "cancelled": 217,
    "newPatients": { "booked": 463, "arrived": 180, "attended": 178 },
    "followUps":   { "booked": 215, "arrived": 109, "attended": 81 }
  },
  "byOperator": [
    {
      "staffId": "…", "staffName": "Maria Ruiz",
      "booked": 109, "arrived": 55, "attended": 53, "noShow": …, "cancelled": …,
      "newPatients": { "booked": 84, "arrived": 39, "attended": 39 },
      "followUps": { "booked": 25, "arrived": 16, "attended": 14 },
      "rank": 1
    }
  ]
}
```

Claves de cada fila de `byOperator` (copiadas de la respuesta real):
`staffId, staffName, booked, arrived, attended, noShow, cancelled, newPatients, followUps, rank`.
`rank` **solo** viene cuando `ranked: true` (gerencia); para la operadora la clave no existe.

Significado: `booked` = citas que ella agendó (canal call center, tipo marcado consulta médica,
seguidas a través de sus reagendos); `arrived` = el paciente llegó; `attended` = el médico lo atendió;
`newPatients`/`followUps` = el mismo desglose para primera vez y seguimiento. La fecha que filtra es la
fecha de la cita (la final, si se reagendó).

## Dónde y cómo

Cliente nuevo en `lib/api/callcenter-missed-assigned.ts`, junto a `getMissedAssignedFunnel`:
`getConsultationBookings(from, to, centerIds?)` → `/callcenter/consultation-bookings`.

1. **Operadora — vista «Lista»** (`callcenter-missed-assigned-button.tsx` /
   `callcenter-missed-assigned-funnel.tsx`): debajo de los contadores del embudo, una fila de
   contadores «Mis consultas agendadas» con el MISMO `CallcenterRangePicker` (`from`/`to`) que ya
   filtra la lista:
   - Agendadas `total.booked` · Llegaron `total.arrived` · Atendidas `total.attended`
   - Nuevos: agendados / llegaron / atendidos (`total.newPatients.*`)
   - Seguimientos: agendados / llegaron / atendidos (`total.followUps.*`)
   - Porcentaje bajo cada uno sobre «Agendadas» (mismo helper `funnelStepPercent`).
   - Nunca mostrar `byOperator` ni `rank` aquí, aunque viniera.
2. **Gerencia — pestaña «Supervisión»** (`callcenter-supervision-panel.tsx`, con el rango de
   `callcenter-supervision-filters.tsx`):
   - Mismos contadores con `total` (totales de todas).
   - Tabla por operadora ordenada por `rank` (columna «#» = `rank`; empates comparten número),
     columnas: operadora, agendadas, llegaron, atendidas, nuevos atendidos, seguimientos atendidos y
     % de llegada (`arrived/booked`). Reutilizar el estilo de `callcenter-supervision-ranking.tsx`.
   - Filtro de centros → `centerIds`.
3. Estados: cargando / error / vacío (`total.booked === 0` → «Sin consultas agendadas en estas
   fechas»). `total` siempre viene (todo en 0 si no hay nada).
4. i18n: todas las etiquetas por `labelKey` (es/en).

## Configuración (otra pantalla, CRUD ya existente)

Qué tipos de cita cuentan como consulta médica es dato: `isMedicalConsultation` en
`GET/POST/PUT /api/v2/appointments/types` (por defecto `true`). Añadir el interruptor «Cuenta como
consulta médica» en la pantalla de tipos de cita.

## Verificado y supuesto

- Verificado en producción (llave admin, 17-dic): las claves y los números de arriba; hoy
  `total.booked` 65, `arrived` 27, `attended` 26.
- La respuesta de la operadora (`ranked: false`, una sola fila, sin `rank`) está verificada con la
  prueba contra Postgres real del BE, **no** con la sesión de una operadora en producción.
