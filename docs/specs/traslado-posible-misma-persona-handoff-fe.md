# Traslado con posible misma persona, y edición con ficha en otro centro

Contrato y reglas: `cmr-be/docs/specs/traslado-posible-misma-persona.md`.

## Preguntar «¿es una de estas fichas la misma persona?»

El destino puede tener una ficha parecida (mismo récord, teléfono o fecha de nacimiento, con un nombre casi
igual). El BE responde 409 `PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER` con `charts` y no escribe nada. La
pantalla pregunta y repite la llamada con `samePersonId` u `otherPersonIds`.

- Lógica: `lib/patients/same-person-question.ts` (`withSamePersonQuestion`). Diálogo:
  `components/transfers/same-person-dialog.tsx` (`useSamePersonQuestion`).
- Se usa en «Traer de …» (alta de paciente), en «Transferir tratamiento» (mismo paciente, otro centro) y al
  aceptar en «Transferencias por aceptar».
- Nada viene elegido. Cerrar la pregunta no mueve nada.
- `charts` vacío = la persona no puede ver ese centro: no se le pregunta. El pase queda pendiente y responde
  el destino al aceptarlo.
- «Traer de …» cuando la ficha de aquí ya existe y no queda nada que pasar (`PATIENT_MOVE_NOTHING`): se usa
  esa ficha.

## Editar un paciente que ya tiene ficha en otro centro

- Se ve el aviso, sin «Traer»: su ficha ya está aquí.
- Con `allowsEdit: true` se puede guardar. Sin él, bloquea y el motivo es el de siempre en una edición.
- El alta no cambia: sigue bloqueada hasta traer la ficha.

## Orden

Los dos cambios se pueden desplegar en cualquier orden, pero primero el BE. Con un BE anterior, `allowsEdit`
no llega (la edición sigue bloqueada) y la pregunta no aparece. Con un FE anterior, un posible duplicado sale
como error y el traslado no se hace.
