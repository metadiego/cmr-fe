# Spec — La apariencia es de toda la app (28-dic-2026)

Decisión del owner: colores, fondo, orden de columnas y módulos los fija el administrador para toda la
app. Nadie los cambia para sí mismo y nada los sobrescribe. Contraparte en cmr-be: `docs/specs/app-wide-look.md`.

## Qué queda por persona
Claro/oscuro, idioma, pantalla de inicio, foto de perfil y contraseña.

## Qué se quita
- `/configuration/preferences/appearance` (colores personales). La foto pasa al menú del avatar.
- Colores por centro, el bloqueo de centro y los cambios temporales en `/configuration/appearance`. Las
  tarjetas por centro quedan solo con ajustes de negocio.
- La pestaña Tema de `/admin` (duplicaba Configuración › Apariencia).
- Personalizar columnas por usuario y la densidad por dispositivo. `/configuration/boards/columns` exige
  `tablero.config`.
- Recordar las columnas de los dos resúmenes de Patient Desk: se eligen con el diálogo abierto y al
  volver a abrirlo salen las de siempre.
- Las dos vistas del día (Clásica y Nueva). `/scheduling/appointments/[date]` redirige a
  `/scheduling/booked` en ese día; el calendario enlaza allí directamente.

## Reglas
- Efectivo = sistema ← centro (sin apariencia) ← usuario (idioma, tema, inicio). El backend descarta el resto.
- Reemplaza `apariencia-personal-en-el-avatar-y-corporativa-en-configuracion.md` en lo que la contradiga.
