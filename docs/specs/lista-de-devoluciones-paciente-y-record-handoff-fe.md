# Handoff FE — La lista de devoluciones muestra el paciente y su récord

> Dueño, 19-dic-2026: «el nombre del paciente no aparece en la lista de devoluciones y raro que nadie
> se haya quejado: agreguémoslo y el número de récord». BE: anexo de
> `cmr-be/docs/specs/devolucion-desde-el-total.md` (PR cmr-be #938).

## Dónde

`components/facturacion/devoluciones-list-view.tsx` (la lista de `/billing/returns` y la de consultas),
tipo `Devolucion` en `lib/api/facturas.ts` y el fetch de `lib/api/facturas-listas.ts`
(`GET /billing/refunds`).

## Qué llega ahora en cada fila (v2, nombres verificados contra producción el 19-dic-2026)

```json
{ "patientId": "…", "patientName": "Aurelio Orengo Vélez", "medicalRecordNumber": "102396", "displayNumber": "D-000035", "clinicName": "CMR Bayamón", "…": "…" }
```

`patientName` y `medicalRecordNumber` pueden ser `null` si el paciente ya no existe.

## Qué se construye

- Dos columnas nuevas después de **Devolución**: **Paciente** (`patientName`; enlace a la ficha del
  paciente con `patientId`, como en la lista de facturas) y **Récord** (`medicalRecordNumber`,
  monoespaciado). Con `null`, «—».
- Añadir `patientName` y `medicalRecordNumber` al tipo `Devolucion`.
- labelKeys: `col.paciente`, `col.record` (ya existen en la lista de facturas; reutilizar).

## No incluido (siguiente paso si el centro lo pide)

Buscar en la lista por nombre o récord: `q` sigue filtrando por número de factura.
