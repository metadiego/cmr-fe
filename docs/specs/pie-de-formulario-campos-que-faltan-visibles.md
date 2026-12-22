# Handoff FE — Lo que falta en un formulario se tiene que VER (pie de formulario compartido)

Origen: 22-dic-2026, Bayamón, cambio de protocolo de la paciente 103271 (Carmen Ayala López). Milka
(Recepción) marcó los paquetes, eligió el producto y «puso las sesiones», y no pudo guardar: «el sistema
me tiraba un mensaje abajo, un error, como que no podía hacer yo ese cambio». En la bitácora de la API no
hay NI UNA llamada suya al cambio de protocolo (ni la simulación): la pantalla la frenó antes de pedir
nada. Con la cuenta maestra el flujo entero funciona (simulación 201 y «Aplicar cambio» habilitado), así
que lo que la frenó fue un obligatorio sin llenar —casi seguro «Sesiones», porque en láser se piensa en
áreas/cantidad— y el aviso que lo dice no se ve.

Palabras del dueño: «¿se muestra claramente al usuario que falta ese campo? Porque si no se ve es un
error también nuestro, quizá apenas lo muestres en la esquina inferior derecha y ni siquiera se ve».

## Qué pasa hoy (verificado en producción, build c0c83b1)

- `components/kit/form-footer.tsx` → `components/kit/missing-hint.tsx` pinta «Para continuar, completa:
  Qué se reemplaza (pendientes) · Producto · Motivo» en **gris `text-muted-foreground`, `text-xs`,
  alineado a la derecha, encima del botón deshabilitado**. En una pantalla llena es invisible.
- Los campos que faltan **no se marcan**: el asterisco rojo es el mismo antes y después de intentar.
- El botón primario está deshabilitado, así que pulsarlo no hace nada ni explica nada.

Lo usan 18 formularios (`grep -rl FormFooter components app`): el arreglo va en el kit, no en el cambio
de protocolo.

## Qué hace el FE

1. **`MissingHint`**: cuando hay `missing` o `reason`, un aviso **ámbar** (`Alert` de aviso, icono de
   advertencia), ancho completo, alineado a la izquierda, texto normal (`text-sm`), con la lista de lo
   que falta. Nunca gris, nunca `text-xs`.
2. **El botón primario no se deshabilita en silencio.** Sigue sin enviar, pero al pulsarlo:
   - marca el formulario como «intentado» (`attempted`), y
   - enfoca el PRIMER campo que falta (`scrollIntoView` + `focus`).
3. **Los campos que faltan se marcan** cuando `attempted` es true: borde `border-destructive`,
   texto bajo el campo «Obligatorio» (`common.form.required`), `aria-invalid`. Pieza compartida: el
   `Field`/`Campo` del kit recibe `error` (ya existe en `components/kit/field.tsx`); los formularios
   pasan `error={attempted && missing.includes(<etiqueta>)}` o, mejor, `FormFooter` expone
   `attempted` por contexto y `Field` lo lee con su `label`.
4. **Cambio de protocolo** (`cambio-protocolo-form.tsx`), además: la línea nueva con producto y
   «Cant.»/«Áreas» llenas pero «Sesiones» vacía muestra el aviso específico «Falta el número de
   sesiones de {producto}» bajo la línea, no solo en el pie.
5. i18n: `common.form.missingPrefix` ya existe; añadir `common.form.required`, `common.form.fixFirst`
   («Completa lo marcado para continuar»). es/en.

## Verificación

Entrar como Recepción de Bayamón, ficha 103271 → pestaña «Cambio de protocolo»: marcar «25 g Vitamina
C» y «LASER INTRAVENOSO», elegir «TERAPIA DEL DOLOR FULL HILT», dejar «Sesiones» vacía y escribir en
«Áreas», pulsar «Aplicar cambio»: el aviso ámbar aparece, «Sesiones» queda marcada en rojo y con el
foco. Al escribir 9 en Sesiones y el motivo, el simulacro carga y el botón aplica.

## Lo que NO cambia (BE)

Nada. `POST /invoices/packages/protocol-change/:id/simulate` y el apply funcionan (verificado por
HTTP el 22-dic con los paquetes de la 103271). El cómputo clínico (9 Vit C → láser, «una sesión más de
todas las áreas») lo decide Waldemar y lo aplica quien tenga `treatment.protocol_change` desde esta
misma pantalla.
