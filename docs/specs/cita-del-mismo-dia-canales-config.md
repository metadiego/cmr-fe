# Handoff FE: qué canales nacen presentes al agendar para HOY (configurable por centro)

**Para:** sesión FE «Recordar punto anterior de la sesión». **BE:** rama `feat/same-day-auto-present-by-channel`
(cmr-be), spec `docs/specs/cita-del-mismo-dia-nace-presente-por-canal.md`.

## Qué pasó

Caguas, 22-dic (récord 57672): el call center agendó una consulta para el mismo día y, con «auto presente
del mismo día» encendido, la cita nació **presente**; recepción vio a una paciente que no había llegado.

## Regla del dueño

Quien RECIBE al paciente decide. La cita del mismo día nace presente solo si el **canal** con que se agendó
está en la lista del centro. Default: solo `frontdesk`. El call center para hoy nace agendada y se ve en
patient desk como citada.

## Qué cambia en el BE

- `GET /api/v2/centers/:id/fiscal-data` → `autoPresentSameDayChannels: string[]` (default `["frontdesk"]`).
- `PUT /api/v2/centers/:id/fiscal-data` → `autoPresentSameDayChannels?: string[]` con valores
  `frontdesk | callcenter | webhook | ia` (400 si otro). `webhook`/`ia` nunca nacen presentes aunque se
  listen.
- Panel de configuración (`GET …/configuration/panel`): ítem nuevo `modulo: centro`,
  `clave: autoPresentSameDayChannels`, `tipo: 'multi'`, `opciones: [...]`, `valor: string[]`,
  `labelKey: configuracion.panel.auto_present_same_day_channels`.

## Qué debe hacer la pantalla

1. Configuración → Centro: debajo del toggle «Auto presente al agendar el mismo día», un grupo de
   casillas (una por `opciones`) con `valor` marcado; guardar con el mismo PUT que el toggle. Si el
   toggle está apagado, las casillas se muestran deshabilitadas (no aplican).
2. Pantalla de citas y patient desk: **nada cambia**. El canal ya se envía por pantalla (`channel:
   'callcenter'` desde scheduling, `'frontdesk'` desde el mostrador).
3. i18n: `configuracion.panel.auto_present_same_day_channels` → «Canales que nacen presentes al agendar
   para hoy» y las opciones (Mostrador, Call center, Puente externo, IA).

## Verificación

Caguas, sesión real del call center: cita para hoy → llega `bookingStatus: booked` (no `arrived`).
Sesión del mostrador: cita para hoy → `arrived`. Comprobar los nombres de campo contra la respuesta real
de `/api/v2` cuando esté en prod (aviso al desplegar).
