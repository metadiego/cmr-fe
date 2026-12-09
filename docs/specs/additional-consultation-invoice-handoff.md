# Handoff FE: «Nueva factura» — factura ADICIONAL de consulta para la misma visita

BE: `cmr-be/docs/specs/factura-adicional-de-consulta.md` (PR en cmr-be, rama `feat/additional-consultation-invoice`).
Fecha: 9-dic-2026.

## Por qué

Bayamón, récord 103079: la factura de consulta 246069 se exoneró (total 0, emitida) y después hubo que cobrarle
aparte una «Copia de récord» de $15 (`COPIAREC01`). En el tablero de consultas, «Facturar» SIEMPRE reabre la factura
que la visita ya tiene (es idempotente), así que el personal no pudo y se hizo a mano por la API. Ahora hay una
acción explícita para hacer **otra** factura de consulta de la misma visita.

## Lo que sirve el BE (v2, lo que usa `apiFetch`)

### Crear la factura adicional

`POST /api/v2/invoices/appointment/:citaId/additional` — permiso `invoice.create` (el mismo que «Facturar»).

Cuerpo (todo opcional):

```json
{ "productId": "<uuid del producto>", "notes": "Copia de récord" }
```

- Crea SIEMPRE un borrador nuevo (no es idempotente: dos clics = dos facturas; deshabilitar el botón mientras
  envía).
- Ligado a la cita (`appointmentId`), `context: "consulta"` (caja de consultas), médico de la cita,
  `isAdditional: true`.
- Con `productId`, nace con esa línea; sin él, nace vacía y el personal elige en el catálogo.
- Responde la factura con sus líneas, la MISMA forma que `POST /invoices/appointment/:citaId` («Facturar»): se
  abre igual, en `/billing/invoices/:id`.
- Se escribe en el centro de la CITA; `?centerIds=<uuid>` es opcional (acota dónde se busca la cita).

Errores:

| HTTP | `code` | `labelKey` | Cuándo |
|---|---|---|---|
| 409 | `INVOICE_ADDITIONAL_NEEDS_MAIN` | `invoice.additional.needsMain` | La visita todavía no tiene factura principal (o está anulada): primero «Facturar». |
| 404 | `ENTITY_NOT_FOUND` | — | La cita no existe o es de un centro donde el usuario no factura. |
| 403 | — | — | Sin `invoice.create` en ese centro. |

### Listar las facturas de una visita

`GET /api/v2/invoices/appointment/:citaId/invoices` — permiso `invoice.read`. Todas las facturas de la visita (la
principal y las adicionales), en orden de creación, cada una con `isAdditional`. Sirve para mostrar «+1 factura» o
la lista para abrirlas.

### Lo que NO cambia

- `POST /invoices/appointment/:citaId` («Facturar») sigue devolviendo la factura **principal**, nunca una adicional.
- La celda de factura del tablero de citas (`factura` en la fila) sigue siendo la principal.
- Toda factura (`GET /invoices/:id`, listas) trae ahora `isAdditional` (`false` en las de siempre).

**Verificar los nombres de campo contra la respuesta REAL de producción** cuando el PR del BE esté desplegado (no
copiarlos de este documento): en `/api/v2` hay un traductor en medio.

## Lo que hay que construir

### 1. Acción «Nueva factura» junto a «Facturar» — `components/tablero/acciones-modal.tsx`

Las acciones de la fila son DATOS de la columna (`render.actions`), no código: hoy «Facturar» es
`{ key, kind: "facturar", permiso: "invoice.create", labelKey, icon }`. Se añade un **kind nuevo**:

- `kind: "facturar_adicional"` → llama a una función nueva en `lib/api/facturas.ts`:

  ```ts
  export function nuevaFacturaAdicional(citaId: string, centroId?: string, body?: { productId?: string; notes?: string }) {
    return apiFetch<FacturaConItems>(`/invoices/appointment/${citaId}/additional`, { method: "POST", body: JSON.stringify(body ?? {}) }, centroId);
  }
  ```

- Mismo flujo que `facturar`: `useSubmit`, al terminar cierra el modal y navega a `/billing/invoices/:id` con
  `centro` y `volver` (copiar el `onSuccess` de `facturar`, mejor extraerlo a una función compartida que usen los
  dos kinds, no duplicarlo).
- Visibilidad: la misma regla que `facturar` (se oculta a quien no tiene el permiso de facturar). El filtro de la
  línea 85 debe cubrir los dos kinds; el BE además ya filtra por el `permiso` declarado en la acción.
- En 409 mostrar el toast con `t(labelKey)` (`invoice.additional.needsMain`).

**Dato a dar de alta** (no es código): en la columna de acciones del tablero de consultas, añadir la acción
`{ "key": "nueva_factura", "kind": "facturar_adicional", "permiso": "invoice.create", "labelKey": "invoice.additional.action", "icon": "<el de facturar>" }`
justo después de «Facturar», desde el editor del tablero (o por API). Hasta que el FE conozca el kind, no se debe
dar de alta (un kind desconocido cae en el botón «pronto»).

### 2. La misma acción en patient-desk

`components/patient-desk/consultation-rows.tsx` ya pinta las acciones de la fila con el MISMO `AccionesModal`
(`RowActions`), leyendo `col.render.actions`. Con el kind del punto 1 y la acción dada de alta en la columna, sale
sola en patient-desk: no hay que tocar nada más ahí. Verificarlo en `/boards/patient-desk` (la pantalla VIVA), no en
`/boards/frontdesk`.

### 3. La pantalla de la factura ofrece el catálogo de consulta

`app/(app)/billing/invoices/[id]/page.tsx` pide el catálogo con `contexto=consulta` cuando la factura tiene
`appointmentId`: la adicional lo tiene, así que ya ofrece el catálogo de consulta. Mejora recomendada: decidirlo por
`factura.context === "consulta"` (el campo que de verdad clasifica la caja) en vez de por `appointmentId`, en las
tres líneas que lo deducen (150, 239, 463). Comprobar que `COPIAREC01` aparece en ese catálogo en Bayamón.

Opcional: en la cabecera de la factura, si `isAdditional`, una etiqueta «Adicional» (`invoice.additional.badge`).

### 4. labelKeys (i18n)

| labelKey | es | en |
|---|---|---|
| `invoice.additional.action` | Nueva factura | New invoice |
| `invoice.additional.badge` | Adicional | Additional |
| `invoice.additional.needsMain` | Esta visita aún no tiene factura de consulta: use «Facturar» primero. | This visit has no consultation invoice yet: use «Bill» first. |

## Verificación (QA)

1. Bayamón, una visita con su consulta ya facturada → «Nueva factura» → abre un borrador nuevo; añadir
   `COPIAREC01`, emitir, cobrar $15 → sale en la caja de consultas.
2. Volver a «Facturar» en la misma fila → abre la factura PRINCIPAL, no la adicional.
3. Visita sin facturar → «Nueva factura» → toast de `invoice.additional.needsMain`.
4. Lo mismo desde `/boards/patient-desk`.
