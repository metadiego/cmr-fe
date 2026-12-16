# Handoff BE → FE: pantalla de configuración del nuevo modelo de disponibilidad de terapias (Plan 1)

Rama del BE: `docs/therapy-availability-model` (cmr-be). Spec: `cmr-be/docs/specs/therapy-availability-model.md`;
plan: `cmr-be/docs/plans/therapy-availability-model.md`. Escrito el 15-dic-2026.

**Resumen:** el BE ofrece 6 rutas nuevas (grupos de puestos, recetas, «juntas»), solo de **configuración**.
**Nada de esto cambia todavía cómo se reserva**: la agenda y el motor de reservas siguen leyendo lo de hoy. Por eso
la pantalla vieja de Configuración › Recursos **se queda tal cual hasta el Plan 3** (sigue gobernando el motor); las
pestañas nuevas conviven con ella y no cambian ninguna cita. El BE puede desplegarse primero: ninguna ruta existente cambia.

Reglas del FE que aplican: la pantalla vive en **Configuración › Recursos** (no en el frontdesk viejo); textos por
`useTranslations`, claves en inglés, en **`messages/es.json` y `messages/en.json` a la vez** (CLAUDE.md regla 3); kit de
formularios (regla 8); lenguaje visual de la regla 10. Los campos de la API son todos en inglés, en v1 y v2; el FE llama v2.

---

## 1. Qué construir

Configuración › Recursos pasa a tener tres pestañas nuevas (la vista vieja se queda como está, ver arriba):

1. **Spot pools («Grupos de puestos»)**: nombre, puestos (`spots`) y, debajo de cada grupo, sus **franjas horarias**
   (time windows). Las franjas **no se mueven de endpoint**: siguen en `/api/v2/resources/time-windows`, y su
   `resourceId` **es el id del grupo** (la migración crea cada grupo con el mismo id que el recurso físico de hoy). Se
   consultan con `?resourceId=<poolId>`. Retirar = `active: false` (nunca se borra).
2. **Recipes («Recetas»)**: una fila por terapia activa del centro: minutos + «por» (sesión / área), el grupo de puestos
   que ocupa, y **quién atiende**: «Necesita» (lista de necesidades), «Nadie» o «Sin decidir» **marcado** (ver 1.1).
3. **Together («Juntas»)**: por terapia, multiselect de otras terapias + «máximo a la vez». Se muestra **simétrico**:
   si A está junto con B, B muestra A (el BE ya lo devuelve así).

### 1.1 Quién atiende (receta)

`recipe.staff` es uno de `needs` | `nobody` | `undecided`.

| `staff` | Qué es | `needs[]` | `poolId` |
|---|---|---|---|
| `needs` | hace falta personal; las necesidades de abajo son obligatorias | al menos 1 | opcional |
| `nobody` | explícitamente nadie (máquina sola) | **vacío** | **obligatorio** (no puede ser `null`) |
| `undecided` | aún sin decidir (es lo que dejó la migración donde no había datos) | lo que haya | opcional |

«Sin decidir» se pinta **marcado** (flag, p. ej. chip de aviso) y el dueño tiene que poder pasarlo a «Necesita» o «Nadie».

Una **necesidad** (`needs[i]`) es **una** de dos cosas (exactamente una):

- una **lista de funciones** (`functions: string[]`, slugs de Funciones de la ficha): la persona debe tener **todas**; o
- una **persona con nombre** (`staffId`, `staff.id`) que trabaje en el centro.

Más `people` (cuántas personas así por sesión, ≥ 1, por defecto 1) y `patientsPerPerson` (a cuántos pacientes atiende a
la vez cada una, ≥ 1, por defecto 1). El selector de funciones solo ofrece funciones activas y **presenciales**
(`in_person`); el de personas, solo personal del centro de la receta (selectores por función, nunca por rol de acceso).

### 1.2 Avisos (warnings) en línea

Cada receta lleva `warnings[]` (en el `GET` y en la respuesta del `PUT`): el FE los pinta junto a la fila, sin bloquear
el guardado. Cada aviso: `{ warning, labelKey, functions?, staffId? }`.

| `warning` | `labelKey` | Cuándo | Campos extra |
|---|---|---|---|
| `whoAttendsNotDecided` | `resources.recipeWarning.whoAttendsNotDecided` | `staff = undecided` | — |
| `nobodyCanDoIt` | `resources.recipeWarning.nobodyCanDoIt` | una necesidad por funciones que nadie cumple (nadie tiene todas esas funciones en persona **y** agenda en el centro) | `functions` |
| `personNotScheduledHere` | `resources.recipeWarning.personNotScheduledHere` | persona con nombre sin fila de agenda en el centro | `staffId` |

Un aviso por necesidad que falla, en el orden de `needs`. Sin receta: `warnings: []`.

### 1.3 «Juntas» (together)

- `with` = slugs de servicio que **un mismo paciente puede recibir a la vez** que esta terapia; funciona **en los dos
  sentidos** (el BE lo guarda una vez y lo devuelve por ambos lados).
- `maxAtOnce` = **cuántas terapias DISTINTAS** (esta incluida) puede estar recibiendo a la vez un paciente mientras
  recibe esta. Cuando se solapan varias reglas **gana la más pequeña**.
- Obligatorio cuando `with` no está vacío; entero **≥ 2**. `with: []` + `maxAtOnce: null` borra la regla.
- **La pareja sin máximo recibe 2.** Si se guarda A con B y B no tenía regla propia, el BE le pone a B
  `maxAtOnce = 2` en el mismo guardado (si no, B quedaría con lista y sin máximo, y ninguno de los dos lados podría
  guardarse primero). Si B ya tenía su máximo, lo conserva. Si B pierde su última pareja, **su regla se queda** (con la
  lista vacía no se aplica; puede ser un número que puso el dueño). El FE avisa con un toast: «A <terapias> se les puso
  máximo 2 a la vez; revísalo» cuando `partnersGivenDefaultMax` no está vacío.
- Es **global** (los dos centros). Hace falta el permiso **`resources.together.config`**, que **no está concedido a ningún
  rol por defecto**: el dueño lo concede a quien deba editarlo. Sin el permiso el `PUT` responde 403; la pestaña debe
  mostrarse en solo lectura (con `resources.read`) y ocultar/desactivar el guardado. Los slugs son los `serviceSlug`
  (`clave` del servicio) de `GET /recipes`.

---

## 2. Rutas

Todas bajo `/api/v2/resources/...` (v1 sirve las mismas con rutas en español: `recursos/grupos-de-puestos`,
`recursos/recetas`, `recursos/juntas`). Todas son `Authorization: Bearer` + `X-Tenant-ID` como el resto. Todas aceptan el
query opcional **`centerIds`** (cadena de UUID de centros **separados por comas**, no un array; mismo `CenterIdsQueryDto`/`commaList` que el resto de la API).
Respuesta siempre en el sobre `{ data, meta }`; el cliente `lib/api/client.ts` ya desenvuelve `data`.

Permisos: `resources.read` (lecturas), `resources.config` (escrituras de grupos y recetas, **en el centro del registro**),
`resources.together.config` (escritura de «juntas»).

### 2.1 Grupos de puestos

**`GET /api/v2/resources/spot-pools`** — permiso `resources.read`; `centerIds` estrecha los centros leídos.
Devuelve `{ id, clinicId, name, spots, active }[]`, **incluidos los retirados** (`active: false`), ordenados por centro y nombre.

**`POST /api/v2/resources/spot-pools`** — permiso `resources.config`. Crea un grupo en **un** centro: el de
`centerIds` (uno solo; más de uno = 400 `VALIDATION_ERROR` `resources.spotPool.oneCenter`) o, si falta, el de la sesión.
Body: `{ name: string, spots: number }` (`name` se recorta: «  NPT Room » → «NPT Room»; no vacío; `spots` entero ≥ 1).
Devuelve el grupo `{ id, clinicId, name, spots, active: true }`.

**`PUT /api/v2/resources/spot-pools/:id`** — permiso `resources.config` en el centro del grupo. Solo cambia lo que se
envía. Body (todo opcional): `{ name?, spots?, active? }`. Devuelve el grupo. `404` si no es visible; `403` sin
`resources.config` en ese centro.

Errores de grupos:

| HTTP | `error.code` | `error.labelKey` | Cuándo | Extra |
|---|---|---|---|---|
| 409 | `CONFLICT` | `resources.spotPool.nameTaken` | el centro ya tiene un grupo con ese nombre (único por centro, tras recortar) | — |
| 400 | `VALIDATION_ERROR` | `resources.spotPool.oneCenter` | `POST` con más de un `centerId` | — |
| 400 | `VALIDATION_ERROR` | `resources.spotPool.inUse` | `active: false` mientras una receta **activa** lo usa | `error.services: string[]` (slugs de esas terapias) |

Un nombre vacío tras recortar **no** produce `labelKey` por REST: el DTO recorta y luego `@IsNotEmpty`, así que es un `400 VALIDATION_ERROR` plano con `details: [{ message }]`. El FE valida **en el cliente** que el nombre no esté vacío y usa los `details` del validador como respaldo.

Para `inUse`, el FE debe decir «cambia o retira antes las recetas de: …» con los slugs. Un grupo **nunca se borra**.

### 2.2 Recetas

**`GET /api/v2/resources/recipes`** — permiso `resources.read`. Una entrada por **servicio activo** de cada centro leído
(estrechado por `centerIds`), ordenadas por centro y `serviceSlug`:

```ts
{
  clinicId: string; serviceId: string; serviceSlug: string;
  recipe: null | {                       // null = aún sin receta
    id: string; poolId: string | null; minutes: number; per: 'session' | 'area';
    staff: 'needs' | 'nobody' | 'undecided'; active: boolean;
    needs: { functions: string[] | null; staffId: string | null; people: number; patientsPerPerson: number }[];
  };
  warnings: { warning: 'whoAttendsNotDecided' | 'nobodyCanDoIt' | 'personNotScheduledHere';
              labelKey: string; functions?: string[]; staffId?: string }[];
}
```

`per = 'area'`: `minutes` es el tiempo **por área** (se multiplica por las áreas/dosis del paciente); `'session'` = fijo.

**`PUT /api/v2/resources/recipes/:serviceId`** — permiso `resources.config` en el centro del servicio. **Reemplaza la receta
entera**, necesidades incluidas (en una transacción): el FE manda siempre el formulario completo. Body:

```ts
{
  poolId: string | null;   // grupo ACTIVO del mismo centro; null = no ocupa puesto (entonces staff no puede ser 'nobody')
  minutes: number;         // entero >= 0
  per: 'session' | 'area';
  staff: 'needs' | 'nobody' | 'undecided';
  needs: { functions?: string[] | null; staffId?: string | null; people?: number; patientsPerPerson?: number }[]; // máx. 20
  active?: boolean;        // por defecto true; false retira la receta
}
```

Devuelve el mismo `RecipeView` de una entrada del `GET` (con `warnings` ya calculados). `404` si el servicio no es visible.
Los contadores deben ser enteros (2.5 o NaN se rechazan en la puerta con 400 del validador, ver 3).

### 2.3 Juntas

**`GET /api/v2/resources/together`** — permiso `resources.read`. Reglas globales (iguales para todo centro; `centerIds` solo
comprueba que el que llama lee ahí): `{ serviceSlug, with: string[], maxAtOnce: number | null }[]`, ordenado por slug;
`with` ordenado; solo salen terapias que tienen regla o pareja. Para pintar **todas** las terapias en la pestaña, cruzar
con `GET /recipes` (los slugs); una terapia sin entrada = sin regla.

**`PUT /api/v2/resources/together/:serviceSlug`** — permiso `resources.together.config`. Body: `{ with: string[], maxAtOnce: number | null }`
(`with` máx. 100, sin repetidos). **Reemplaza todas las parejas que tocan ese slug** y su máximo (también las del otro
lado). Devuelve `{ serviceSlug, with, maxAtOnce, partnersGivenDefaultMax: string[] }`: los slugs de las parejas que no
tenían regla y recibieron `maxAtOnce = 2` en este guardado (vacío si todas tenían la suya). Como el cambio es simétrico, **tras guardar el FE refresca el `GET`
completo** (las filas de las otras terapias también cambiaron).

**Quitar pide confirmación.** Si el guardado quita parejas o quita el máximo, el API responde
`428 ACTION_REQUIRES_CONFIRMATION` con `action: "resources.together.remove"`,
`actionLabelKey: "confirmation.action.togetherRemove"` y `params: { serviceSlug, removedPairs: string[],
removesMaxAtOnce: boolean }`. Se usa el mismo diálogo de confirmación que el resto de la app; al aceptar, se repite el
mismo PUT con la cabecera `X-Confirm-Action: resources.together.remove`. Hace falta la etiqueta i18n
`confirmation.action.togetherRemove` («Quitar terapias que se reciben juntas»). Un guardado que solo añade o cambia el
máximo no pregunta. Quitar (`{ with: [], maxAtOnce: null }`) acepta un slug que ya no es ningún servicio, para limpiar
reglas de un slug renombrado.

---

## 3. Forma de los errores

El sobre de error es `{ error: { code, message, details? } }` pero **los datos de dominio van al nivel superior del
objeto `error`, NO bajo `details`** (el filtro de excepciones del API descarta `details` para los errores de dominio;
`details` solo trae los mensajes del validador de DTO). Además trae `labelKey` cuando el error es de dominio.

**`400 RECIPE_INVALID`** (`labelKey: resources.recipe.invalid`): la receta se rechaza **entera**, con **todos** los problemas:

```jsonc
{ "error": { "code": "RECIPE_INVALID", "labelKey": "resources.recipe.invalid", "message": "...",
             "problems": ["nobodyWithNeeds", "unknownFunction"],
             "functions": ["xyz"],            // solo si hay funciones culpables
             "staffIds": ["<uuid>"] } }       // solo si hay personas culpables
```

`error.problems` (cada uno a lo sumo una vez):

| problem | Significado |
|---|---|
| `inactiveService` | el servicio está retirado y la receta se manda activa (con `active: false` sí se guarda, para retirarla) |
| `needsWithoutNeeds` | `staff = needs` pero `needs` vacío |
| `nobodyWithNeeds` | `staff = nobody` pero hay necesidades |
| `noPoolNoStaff` | `poolId = null` con `staff = nobody` (no ocupa nada y no necesita nadie) |
| `needOneOfFunctionOrPerson` | una necesidad sin función ni persona, o con las dos |
| `badCount` | `minutes`, `people` o `patientsPerPerson` no son enteros válidos |
| `poolNotInCenter` | el grupo no es un grupo **activo** de este centro |
| `unknownFunction` | slug de función inexistente (`error.functions`) |
| `inactiveFunction` | función retirada (`error.functions`) |
| `notInPersonFunction` | función que no es presencial (`error.functions`) |
| `staffNotInCenter` | la persona no trabaja en este centro (`error.staffIds`) |

**`400 TOGETHER_INVALID`** (`labelKey: resources.together.invalid`): `error.problems` entre `selfPair` (una terapia consigo
misma), `maxRequired` (lista sin máximo), `maxTooSmall` (máximo < 2), `unknownService` (slug que no es servicio de
ningún centro; `error.slugs: string[]` con los culpables).

**`400 VALIDATION_ERROR`** del grupo de puestos: ver 2.1 (`labelKey` propio). Errores del validador de DTO (tipos, `name` vacío, `spots < 1`, `maxAtOnce < 2`): `400 VALIDATION_ERROR` con `details`.
`404 ENTITY_NOT_FOUND` (grupo o servicio no visible), `403` (sin el permiso en ese centro), `409 CONFLICT` (nombre repetido).

El FE debe traducir por **`labelKey`** y, para `problems`, por `resources.recipe.problem.<problem>` / `resources.together.problem.<problem>`
(claves nuevas, abajo; el BE manda el nombre del problema, no una `labelKey` por problema).

---

## 4. Claves de i18n nuevas (en `es.json` y `en.json` a la vez)

Las que el BE **envía** como `labelKey` (verificadas en el código del BE):

- `resources.spotPool.nameTaken`, `resources.spotPool.oneCenter`, `resources.spotPool.inUse`
- `resources.recipe.invalid`, `resources.together.invalid`
- `resources.spotPool.nameRequired` (solo MCP: REST no lo produce, ver 2.1; añadirla igual por si el FE la reutiliza en su validación de cliente)
- `resources.recipeWarning.whoAttendsNotDecided`, `resources.recipeWarning.nobodyCanDoIt`, `resources.recipeWarning.personNotScheduledHere`

Las que el FE **elige por sí mismo** (BE no las manda, las construye el FE a partir de `problems`; nombres sugeridos, en inglés):

- `resources.recipe.problem.<inactiveService|needsWithoutNeeds|nobodyWithNeeds|noPoolNoStaff|needOneOfFunctionOrPerson|badCount|poolNotInCenter|unknownFunction|inactiveFunction|notInPersonFunction|staffNotInCenter>`
- `resources.together.problem.<selfPair|maxRequired|maxTooSmall|unknownService>`
- Etiquetas de pestañas y campos (Spot pools / Recipes / Together; «Sin decidir», «Nadie», «Necesita»; «máximo a la vez»).

Textos sugeridos para `maxAtOnce`: «Máximo de terapias a la vez (esta incluida): cuántas terapias **distintas** puede estar
recibiendo un paciente al mismo tiempo mientras recibe esta. Si se solapan varias reglas, gana la más pequeña».

---

## 5. Notas de ejecución

- **Datos iniciales**: la migración del BE rellena grupos y recetas desde los recursos de hoy; las terapias sin datos
  quedan `undecided`. El dueño las rellena desde esta pantalla (to-do del dueño en `todo/README.md`).
- **MCP**: las mismas capacidades existen como herramientas (`list_spot_pools`, `upsert_spot_pool`, `list_therapy_recipes`,
  `set_therapy_recipe`, `list_together_rules`, `set_together_rule`); el FE no las usa.
- **Swagger**: `/api/docs`, etiqueta `resources`.
- **Después del Plan 3**: la pantalla vieja de Recursos se retira y estas pestañas pasan a gobernar el motor; no hay que
  hacerlo ahora.
- Pruebas FE sugeridas (solo `lib/**`): el mapeo de `problems` → claves y el orden de los avisos.
