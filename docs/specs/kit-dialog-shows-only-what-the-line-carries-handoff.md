# Handoff FE: «Personalizar kit» muestra solo lo que la línea lleva de verdad

Pedido del dueño, 9-dic-2026. Caguas, factura 001784 (récord 16268).

## Qué pasó

La cajera vendió dos PROTOCOLO RODILLA y subió el precio a mano a 10,000. Abrió «Personalizar kit» y
vio la Infiltración Intraarticular en la lista, así que dio por hecho que la factura la llevaba. El
recibo impreso no la traía, porque la factura no la llevaba: `optionalItemsIncluded` estaba vacío.

La causa está en `components/facturacion/personalizar-kit-dialog.tsx`, en el `useMemo` de `base`
(líneas 65-78). Cuando la línea no tiene personalización, la base es la receta del catálogo
(`listComponentes`), filtrada solo por `active !== false && !estimated`. **No quita los componentes
OPCIONALES que la línea no incluye.** La infiltración es `optional: true`, `includedByDefault: false`
y tiene un recargo de 3,000, así que aparece como si estuviera dentro del kit.

El recibo (`recibo-termico.tsx`, «Incluye:») lee `item.contenido` del BE, que sí aplica la regla.
Por eso la pantalla y el papel no coincidían.

## Qué cambia

1. En la base sacada de la receta, un componente entra solo si se cumple una de estas condiciones:
   - no es opcional (`!c.optional`);
   - es `includedByDefault`;
   - su `componentId` está en `item.optionalItemsIncluded`.

   Es la misma regla que aplica el BE al armar `contenido`.
2. Debajo de la lista, si quedan opcionales sin incluir, una línea gris lo dice. Por ejemplo:
   «No incluido: Infiltración Intraarticular (+$3,000). Se añade con Opcionales.» En una factura
   emitida se añade con «Agregar componente». El texto va por `labelKey` en `messages/es.json` y
   `en.json`.
3. Una sola pieza: si otra vista arma la composición de un kit a partir de la receta (búsquelo con
   grep: `listComponentes(`), debe usar la misma función de filtrado. No se copia la regla en cada
   sitio.
4. Una prueba que lo impida otra vez: una receta con un opcional no incluido no aparece en la base, y
   el mismo opcional, una vez incluido, sí aparece.

## Lo que pide el dueño: que la cajera lo VEA en la línea (9-dic, prioritario)

No basta con corregir la ventana. Lo que pide el dueño: «un color, un mensaje que exista y avise
claramente que incluye la infiltración».

1. **En la propia línea de la factura** (`app/(app)/billing/invoices/[id]/page.tsx`, debajo de la
   descripción), toda línea de kit con opcionales muestra un chip por cada opcional. Vale para
   cualquier kit y cualquier opcional, no solo la infiltración:
   - **Incluido**: chip verde, «✓ Incluye Infiltración Intraarticular».
   - **No incluido**: chip neutro e informativo (gris o azul, **no** ámbar ni rojo), «Sin Infiltración
     Intraarticular (+$3,000)», con un clic que abre Opcionales (en borrador) o «Agregar componente»
     (en emitida, si tiene el permiso).

   Se ve en borrador y en emitida, sin abrir nada. Datos: `GET /invoices/:id/items/:itemId/optional-items`
   (`incluido`, `nombre`, `precioIncremental`).
2. **Excluir un opcional es NORMAL**, no un error (dueño, 9-dic: «muchas veces NO debe incluir la
   infiltración… se excluye, pero es bueno informar»). Por eso **no hay ninguna pregunta ni aviso
   que interrumpa el cobro o la emisión**. La información está siempre visible en la línea y en
   «Personalizar kit»: la cajera ve qué lleva y qué no, y nada le pide confirmar.
3. Textos por `labelKey`; colores por los tokens semánticos del tema (éxito / advertencia), no
   literales.

## Datos del BE (verificados en producción el 9-dic)

- `GET /api/v1/invoices/:id/items/:itemId/optional-items` devuelve
  `[{ componenteId, nombre, cantidad, precioIncremental, incluido }]`.
- El componente del catálogo trae `optional`, `includedByDefault` e `incrementalPrice`.
- La factura 001784 ya quedó reparada: la línea lleva la infiltración (cantidad 2) y el total sigue
  en 14,244.51. Sirve como caso para comprobar que pantalla y recibo coinciden.

## Verificación

En la factura 001784 de Caguas, «Personalizar kit» y el recibo deben listar los mismos 7 componentes.
En un borrador nuevo de PROTOCOLO RODILLA sin opcionales, la infiltración no aparece en la lista y sí
aparece en la línea «No incluido».
