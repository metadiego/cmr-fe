import assert from "node:assert/strict"
import { test } from "node:test"

import { eventRefreshes, NOT_ABOUT_THE_DAY } from "./live-refresh.ts"

// docs/specs/patient-desk-live-refresh.md
const cases: [string, Parameters<typeof eventRefreshes>, boolean][] = [
  ["a visible tab reloads", [{ entity: "sesion" }, { visible: true }], true],
  ["a hidden tab waits until it is seen", [{ entity: "sesion" }, { visible: false }], false],
  ["a hidden screen that must keep up (the nursing alarm) reloads", [{ entity: "panel_notificacion" }, { visible: false, whileHidden: true }], true],
  ["another entity than the only one asked for", [{ entity: "sesion" }, { only: "cita", visible: true }], false],
  ["an ignored entity", [{ entity: "alerta" }, { ignore: NOT_ABOUT_THE_DAY, visible: true }], false],
  ["an unknown entity is never ignored", [{ entity: "something_new" }, { ignore: NOT_ABOUT_THE_DAY, visible: true }], true],
]
for (const [name, args, expected] of cases)
  test(name, () => assert.equal(eventRefreshes(...args), expected))
