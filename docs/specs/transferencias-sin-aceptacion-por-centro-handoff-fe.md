# Handoff FE: aceptación de transferencias configurable por centro, y correo

**BE:** `cmr-be/docs/specs/transferencias-sin-aceptacion-por-centro.md` (dueño, 12-dic-2026).

## Qué cambió en el BE

1. **Ajuste nuevo por centro:** `transfersRequireAcceptance` (boolean, por defecto `true`). Lo decide el
   centro **destino**.
   - `true`: igual que hoy. El pase o la transferencia nace `pendiente` y el destino la acepta en la
     bandeja.
   - `false`: se aplica en el momento de pedirla. Las mismas puertas responden ya `aplicada`.
2. **Correo:** cada pase de paciente o transferencia de paquetes entre centros manda un correo de quien
   lo hizo a quien recibe: Gerencia, Recepción y Facturación del centro destino, mediante el permiso
   `invoice.transfer.notify`. El FE no tiene que hacer nada; solo saberlo.

## Lo que tiene que hacer el FE

### 1. El interruptor en los ajustes del centro

En la misma pantalla y con el mismo formulario donde ya están «Reabrir factura» y los de auto-presente:

- **Leer:** `GET /api/v2/centers/:id/tax-details` (v1 `centros/:id/datos-fiscales`). La respuesta trae
  `transfersRequireAcceptance: boolean`.
- **Guardar:** `PUT` a la misma ruta con `{ "transfersRequireAcceptance": false }`. Usa el permiso
  `centers.fiscal.write`, como el resto del formulario.
- **Etiqueta** (i18n): `centers.transfersRequireAcceptance`, «Las transferencias que llegan a este centro
  requieren aceptación».
- **Ayuda:** «Si está apagado, un paciente o tratamiento que otro centro pasa aquí queda aplicado al
  momento, sin esperar a que alguien lo acepte».

### 2. La respuesta de pasar paciente o transferir paquetes

`POST /patients/:id/transfer-to-center`, `POST /invoices/packages/:id/transfer` y
`POST /invoices/packages/transfer-many` pueden responder ya **aplicada**:

- Pase de paciente: `status: 'aplicada'`, y `chart.id` es la ficha del destino.
- Paquete: `estado: 'aplicada'`, con `paqueteDestinoId`.

La pantalla **no** debe decir «pendiente de aceptar» si llega `aplicada`. Toast sugerido:
`transfers.appliedNow`, «Paciente pasado a {centro}» o «Tratamiento transferido a {centro}».

### 3. Si no se pudo aplicar sola

Si el destino no pide aceptación pero aplicarla falló (por ejemplo, el récord ya lo tiene otra persona
allí), la respuesta llega **pendiente** y `meta.advertencias` trae:

```json
{ "code": "TRANSFER_AUTO_ACCEPT_FAILED", "labelKey": "transfers.autoAcceptFailed" }
```

Mostrar un aviso, no un error: `transfers.autoAcceptFailed`, «No se pudo aplicar sola: quedó esperando
en Transferencias por aceptar del otro centro».

### 4. Roles

El permiso nuevo `invoice.transfer.notify` aparece en la pantalla de roles. Etiqueta sugerida: «Recibir
el correo de transferencias que llegan al centro».

## Estado en producción

Lo dice la respuesta de cierre del BE. Después del despliegue se pone `false` en Bayamón y en Caguas.
