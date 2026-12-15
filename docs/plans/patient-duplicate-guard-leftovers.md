# Plan: pendientes del control de duplicados (5 y 7 de `cmr-app/todo/README.md`)

Handoff original: `docs/specs/patient-duplicate-guard-handoff-fe.md` (todo lo que pedía está en producción
con fe#185). Esto son los restos.

## 5. Clave real del menú para los dos catálogos

- El BE siembra `config-relation-types` y `config-priority-flags` (cmr-be `docs/specs/menu-patient-catalogs.md`).
- FE: `lib/nav/manifest.ts` pasa de la clave inventada `config-prioridad-flags` a `config-priority-flags`;
  `config-relation-types` ya era la buena. Etiquetas `nav.relationTypes` y `nav.priorityFlags` en
  `es.json` y `en.json` (mismo texto que el título de cada pantalla).
- Orden de salida: este PR primero; después el BE y su `seed-menu` (si no, el menú enseñaría la clave en crudo).

## 7. Restos del FE

1. **Teléfonos en la identidad del paso.** `guardIdentity` usaba el teléfono recortado tal cual: escribir el
   mismo número con otro formato («(787) 555-0101» por «7875550101») dejaba el paso viejo y perdía la relación
   elegida. Ahora usa el mismo conjunto de dígitos que el BE (`phoneSet`: últimos 10 dígitos, sin relleno ni
   fragmentos de menos de 7), sin importar en qué campo esté cada número. Test en
   `lib/patients/duplicate-guard-identity.test.ts`.
2. **Cambiar fecha de nacimiento o sexo borra la relación elegida.** Se queda así a propósito: la respuesta
   era para otros datos, y con la fecha o el sexo cambia el veredicto del BE. Sin cambio.
3. **La caja Familia leía solo el centro de la ficha.** La ficha se lee en todos los centros que la persona
   puede leer, pero Familia, «Comparte teléfono» y el buscador de «Añadir familiar» pedían solo el centro de
   la ficha: un familiar de otro centro legible salía enmascarado y no se podía buscar. Ahora los tres usan
   el alcance de lectura del BE (sin `centerIds`), como la ficha. El BE ya acepta enlazar a un paciente de
   cualquier centro legible.
   - El buscador de pacientes (`PacienteSelect`, compartido) dice el centro de cada fila cuando los
     resultados vienen de más de un centro (`mixesCenters`, test en `lib/patients/family.test.ts`): dos
     «María Rivera» de centros distintos ya no se ven iguales. Vale también para la agenda.

## Verificación

- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- En el navegador, con una sesión que lee los dos centros: Familia de un paciente con un familiar del otro
  centro (sale con nombre), buscar en «Añadir familiar» un paciente del otro centro (sale con su centro), y el
  menú Configuración con las dos entradas tras el seed del BE. Claro/oscuro y 375 px.
