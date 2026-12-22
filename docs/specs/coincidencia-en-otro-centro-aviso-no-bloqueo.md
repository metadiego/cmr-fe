# Handoff FE: una coincidencia de paciente en OTRO centro es un aviso, no un bloqueo

**Para:** sesión FE «Recordar punto anterior de la sesión». **BE:** PR `fix/other-center-match-never-blocks`
(cmr-be), spec `docs/specs/patient-duplicate-guard.md` «Decisión del 22-dic-2026».

## Qué pasó

Caguas, 22-dic 11:10 (Laesi): al corregir el teléfono de la paciente 16371, el formulario mostró
«Paciente de CMR Bayamón · …4387 ya existe con el mismo nombre y el mismo teléfono. Es el mismo paciente:
ábrelo y úsalo» y **no dejó guardar**; pero esa ficha no se puede abrir desde Caguas. Bloqueo sin salida.

## Regla del dueño

Una clínica, dos localidades: el paciente es el mismo. Cada localidad tiene su ficha. Una coincidencia en
otro centro **nunca bloquea**: se avisa en una línea y se ofrece traer la ficha.

## Qué cambia en el BE (ya en el PR)

- `POST /api/v2/patients` y `PUT /api/v2/patients/:id` ya **no responden 409** por una coincidencia cuya
  `centerId` no es el centro que se escribe, sea cual sea su `rule`.
- `POST /api/v2/patients/duplicate-check` sigue devolviendo esas coincidencias con `otherCenter: true`,
  `centerId`, `centerName` y `phoneLast4` (y `firstName`/`lastName`/`medicalRecordNumber` solo si quien
  escribe lee ese centro; si no, `null`).

## Qué debe hacer la pantalla (alta y edición de paciente)

1. En la lista de coincidencias, toda coincidencia con `otherCenter: true` se pinta como **aviso**
   (ámbar, una línea), no como problema rojo, y **no deshabilita Guardar**:
   «Ya tiene ficha en {centerName} · tel. …{phoneLast4}{, récord N si viene}. Es la misma persona.»
2. Botón en esa línea: **«Traer de {centerName}»** → `POST /api/v2/patients/{id}/transfer-to-center`
   con el centro activo como destino (antes `…/transfer-to-center/simulate` para mostrar el récord con
   el que llegaría: si viene `recordHeld`, decirlo en la misma línea: «llegará con el récord N; el
   original X queda guardado»). Al terminar, abrir la ficha creada en este centro.
3. Si el usuario no la trae y guarda, se guarda. Nada más que avisar.
4. Las coincidencias del **mismo** centro siguen exactamente igual (rojas, bloquean según su `rule`).

## Verificación

- Con la sesión real de Caguas, ficha 16371: corregir el teléfono → guarda; aparece la línea ámbar con
  «CMR Bayamon · …4387». `Ver coincidencias` ya no dice «ábrelo y úsalo» para ese caso.
- Caso de control en el mismo centro (sin guardar): dos fichas de Caguas con mismo nombre y teléfono →
  sigue rojo y bloquea.
