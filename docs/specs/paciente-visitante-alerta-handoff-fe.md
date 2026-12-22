# Handoff FE — El paciente de otro centro con cita aquí se ve aquí (aviso, no bloqueo)

BE: `cmr-be/docs/specs/paciente-de-otro-centro-con-cita-aqui-se-ve-aqui.md` (PR cmr-be, 22-dic-2026).

## Qué cambió en el BE

Hasta hoy, un paciente cuya ficha es de otro centro daba **404** en `GET /patients/:id` y en
`GET /patients/:id/priority-flags` desde el centro que lo recibía (Caguas con la 57672 de Bayamón,
22-dic: cuatro 404 de la ficha abierta desde el mostrador). Ahora:

- `GET /patients` y `GET /patients/:id` (v1/v2) también devuelven a los pacientes que tienen **una
  cita en alguno de los centros del alcance**. La ficha NO se mueve: `clinicId`/`clinicName` siguen
  diciendo de dónde es.
- Campos nuevos (mismo nombre en v1 y v2):
  - `visitor: true` — la ficha es de un centro fuera del alcance del que mira (en la lista y en la ficha).
  - `visitingAt: "<clinicId>"` — solo en la ficha: el centro del alcance donde tiene la cita.
- Las rutas `/patients/:id/...` (banderas, notas, familia, etc.) ya resuelven en `visitingAt`: no hay
  que mandar `centerIds`.

## Qué hace el FE

1. **Ficha y panel del paciente (patient-desk `patient-detail.tsx`, ficha de Pacientes):** si
   `visitor === true`, mostrar un aviso persistente, no un bloqueo:
   «Ficha de {clinicName} · récord {record}. Se atiende aquí por su cita.» (labelKey
   `patients.visitor.notice`). Color de aviso (ámbar), nunca error.
2. **Lista/búsqueda de pacientes:** una etiqueta pequeña «{clinicName}» en la fila cuando `visitor`.
3. **No cambiar** la lógica de 404: si el BE sigue dando 404 es que el paciente ni es del centro ni tiene
   cita en él.
4. i18n: `patients.visitor.notice`, `patients.visitor.tag` (es/en).

## Verificación

Entrar como una recepcionista de Caguas y abrir desde el mostrador a la paciente 57672 (Yumarie
Santillán Rosado, ficha de Bayamón, cita de seguimiento 22-dic en Caguas): la ficha abre, con el aviso,
y las banderas de prioridad cargan.
