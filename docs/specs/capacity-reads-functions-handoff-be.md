# Handoff BE → FE: el cupo, «quién está libre» y los selectores leen Funciones + Horario (PR 3)

Rama del BE: `feat/capacity-reads-functions` (cmr-be). Spec: `cmr-be/docs/specs/capacity-reads-functions.md`;
plan: `cmr-be/docs/plans/capacity-reads-functions.md`. Escrito el 28-nov-2026.

**Resumen para el FE:** ninguna ruta nueva, ninguna ruta cambia de forma. Hay **dos campos nuevos opcionales**
(`staffWarning`, y `group`/`worksHere` en los selectores) y **un campo que cambia de contenido**
(`servesInCenters`). Un FE que no los use sigue funcionando igual (por eso el BE puede desplegarse primero).

---

## 1. Lo que el FE tiene que hacer

### 1.1 Separador «Otros con esta función» en los selectores de personas

Los selectores de médicos, enfermeras, técnicos y las columnas de tablero con `render.capacidades` ya **no**
salen de la etiqueta `capabilities` ni de `service_centers`: salen de **quien tiene la función** (Funciones de la
ficha). Vienen ordenados así: primero quien **trabaja en el centro** del selector (tiene agenda allí, o es su
centro de origen), después el resto de quien tiene la función. **Nunca vacío** mientras alguien la tenga.

El FE pinta un separador «Otros con esta función» entre las dos partes:

| Origen de las opciones | Campo nuevo | Valores |
|---|---|---|
| Fuentes de tablero (`optionsSource` `medicos`, `enfermeras`, `tecnicos`, `personal`) | `group?` en cada opción (`{ value, label, group? }`) | `'here'` \| `'others'` |
| `GET /api/v2/staff/capacity-by/:capacidad` (y v1 `personal/por-capacidad`) | `worksHere: boolean` en cada fila | `true` = sección de arriba |
| `GET /api/v2/staff?capacity=<palabra>` (p. ej. `getMedicos`, `capacity=medico`, 9 sitios) | `worksHere: boolean` en cada fila | ídem |

- El orden ya viene hecho del BE (aquí → otros, cada parte por nombre): **no reordenar**, solo insertar el
  separador antes de la primera fila con `group: 'others'` / `worksHere: false`.
- Si el campo no viene (BE viejo), no se pinta separador.
- `:capacidad` sigue aceptando las palabras de hoy (`medico`, `enfermera`, `tecnico`…); además acepta slugs de
  función (`technician`, `service-laser`) o de servicio (`laser`).
- Cambio que el dueño ya decidió (D3): el selector de médicos de «Agregar cita» y de la reserva cambia **ya**:
  en Caguas se puede elegir a un médico de Bayamón desde «Otros». Los tres médicos de Bayamón sin agenda salen
  arriba en Bayamón (por su centro de origen).
- «Otros» en REST/MCP llega hasta los centros donde quien mira puede leer personal (`staff.read`); no hace falta
  nada en el FE para eso.
- Asignar un aviso de panel o «tomar un paciente» a alguien de «Otros» **se permite** (decisión D5): el BE ya no
  responde 400 por ser de otro centro, solo si la persona no tiene la función.

Sitios del FE (verificados en `ba772fb`): `lib/api/personal.ts:214` (`capacity-by`), `lib/api/personal.ts:221`
(`getMedicos`), `lib/api/facturacion-config.ts:37`, y el componente de select de tablero que pinta las opciones
de `optionsSource`.

### 1.2 Aviso en Configuración › Recursos (consumo por servicio)

`GET /api/v2/resources/configuration` (y MCP `resources_configuration_board`): cada línea de `resources[]` lleva

```ts
staffWarning: null | { code: string; labelKey: string }
```

| `code` | `labelKey` | Qué significa | Texto propuesto (es / en) |
|---|---|---|---|
| `RESOURCES_NO_FUNCTION_FOR_SERVICE` | `resources.noFunctionForService` | El servicio no tiene función en el catálogo (o está inactiva o es «para cualquier centro") | «Este servicio no tiene función: nadie puede marcarse como capaz de hacerlo. Créala en Funciones.» / «This service has no function yet: nobody can be marked as able to do it. Create it under Functions.» |
| `RESOURCES_NOBODY_WITH_FUNCTION` | `resources.nobodyWithFunction` | Nadie con agenda en este centro tiene la función | «Nadie con horario en este centro hace este servicio: el cupo no tiene techo de personal. Dale la función a alguien o ponle horario aquí.» / «Nobody scheduled at this center does this service: capacity has no staff limit. Give someone the function or schedule them here.» |

- `null` = la línea no necesita persona, o alguien del centro la puede atender.
- Una línea con aviso **no tiene techo de personal** (manda el puesto): el aviso es para que alguien arregle el
  dato. Pintarlo como advertencia (no error) junto a la línea, con enlace a la ficha › Funciones / Horario.
- Textos por `labelKey` (i18n es + en), nada soldado en el componente.

Sitio del FE: `resources-config.tsx` (pantalla de configuración de recursos).

## 2. Lo que cambia sin tocar el FE (para que nadie se sorprenda)

### 2.1 Pastillas de centro de la lista de personal (`servesInCenters`)

`servesInCenters` (lista `GET staff`, una ficha `GET staff/:id`, `capacity-by`) mantiene su forma; ahora son los
centros del alcance donde la persona **trabaja**: alguna fila activa de su agenda allí, o su centro de origen
(decisiones D6–D8). Antes salía de `service_centers`.

- Un admin con agenda los martes en Bayamón y origen Caguas sale con pastillas Caguas + Bayamón y aparece al
  filtrar por Bayamón (era el hallazgo del dueño del 28-nov).
- Quien no tiene agenda (admin, gerencia) sale solo en su centro de origen (D8). Para que salga en los dos, se le
  pone agenda en los dos.
- Quien hoy sale en un centro **solo** por `service_centers` (sin agenda ni origen allí) **sigue saliendo** en la
  lista de ese centro durante el PR 3, pero **sin pastilla** de ese centro (`servesInCenters` = `[]` para ese
  centro). `lib/personal/staff-clinics.ts` ya cae al centro de origen cuando la lista está vacía: no hay que
  cambiar nada. En el PR 4 esas personas dejarán de salir allí (D7).

### 2.2 La lista de personal se amplía (D7)

Un lector de un centro ve también a quien tiene agenda en su centro aunque su `service_centers` no lo diga. Nadie
desaparece de ninguna lista ni selector en el PR 3.

### 2.3 Las casillas de centros de la ficha

`PUT staff/:id/centers` sigue existiendo (se retira en el PR 4) y el FE ya no lo llama (`updatePersonalCentros`
no tiene llamadas): no ofrecer casillas de centros en la ficha. Dónde trabaja alguien se dice con su **Horario**
(agenda), que ya edita la pantalla de la ficha.

### 2.4 El cupo y «quién está libre»

Sin cambios de forma. Cambian los números: el cupo de una terapia cuenta solo a quien tiene la función del
servicio y está de turno **en ese centro** (por su agenda, sus cambios de un día y sus ausencias); la cola por
terapia ofrece a quien tiene la función del servicio y está hoy en este centro. La reserva de horas de médicos
(`listHorarios`) **no cambia**.

## 3. Orden de salida

1. BE primero (los campos nuevos son opcionales; el FE viejo los ignora).
2. FE después: separador «Otros» y aviso de configuración.
3. Rollback del BE: revertir el merge deja el código viejo; el FE con el separador tolera que falten los campos.

## 4. Comprobación en pantalla (tras desplegar)

- Caguas, «Agregar cita»: médicos de Caguas arriba; un médico de Bayamón aparece bajo «Otros».
- Bayamón: Edwin Perez, Emmanuel Martinez, Idamys Herrera (sin agenda) arriba, por su origen.
- Configuración › Personal, filtro Bayamón: aparece quien tiene agenda en Bayamón, con su pastilla.
- Configuración › Recursos: las líneas sin nadie con la función muestran el aviso con su texto en es y en en.
