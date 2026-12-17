# Handoff (cmr-be → cmr-fe): call-center redesign, the whole frontend side

Backend: cmr-be `docs/specs/callcenter-redesign.md` and its three plans
(`docs/plans/callcenter-redesign-1-patient-phones.md`, `-2-one-call-center.md`, `-3-facts-and-guesses.md`).
Owner decisions of 14 and 15 dec 2026. Three backend PRs; each has its frontend PR described below.

## Release order at a glance

| Step | Repo | What |
|---|---|---|
| 1 | BE | PR 1, patient phones: cmr-be #908 (still accepts the old phone fields, still returns `phone`) |
| 2 | FE | PR 1 below |
| 3 | FE | PR 2a below: lines without a center (works against today's backend) |
| 4 | BE | PR 2, one call center (ends PR 1's window: `phone`/`whatsapp` gone from patient endpoints; settings still accept `centerId`, ignored) |
| 4b | FE | PR 2b below: settings without a center, the two new settings fields |
| 5 | FE | PR 3 below, with the `??` fallbacks |
| 6 | BE | PR 3, journeys |
| 7 | FE | delete the PR 3 fallbacks |

Regenerate `lib/api/schema.d.ts` after each backend deploy.

## PR 1 — A patient has a list of phones

Backend: cmr-be `docs/specs/callcenter-redesign.md` §1, plan `docs/plans/callcenter-redesign-1-patient-phones.md`
(PR 1 of the call-center redesign). Owner decision, 15-dec-2026.

### What changes in the API
Status: built on cmr-be `feat/patient-phones`, draft PR https://github.com/metadiego/cmr-be/pull/908 (15-dec-2026),
not merged yet. FE side built: draft PR https://github.com/metadiego/cmr-fe/pull/189 (merge after #908 is live). Until it is deployed, build against a local backend on that branch.
- Patient reads (`GET /patients`, `GET /patients/:id`): `phones: [{ id, number, label, whatsapp, primary }]` (primary
  first) and `primaryPhone`. Numbers are E.164 (`+17875551234`). `homePhone`, `officePhone`, `preferredPhone`,
  `whatsapp` disappear; `phone` (= the primary number) stays ONLY until backend PR 2 (window shim), then disappears too.
- Patient create/update: `phones: [{ number, label?, whatsapp?, primary? }]` (max 20), any written format; the backend
  cleans it. Sending `phones` replaces the whole list. A value that is not a phone →
  `400 { code: PATIENT_PHONE_INVALID, labelKey: 'patients.phoneInvalid', index, value }` (`index` = which
  entry). The same number twice is merged. Exactly one primary is kept (none marked → the first one).
- Window shim until backend PR 2: create/update still accept `phone`, `whatsapp`, `homePhone`, `officePhone` as slots
  (`phone` replaces the primary, home/office replace the number with that label, `whatsapp` flags or adds its number;
  an empty value removes nothing). `preferredPhone` is accepted and ignored. Stop sending them in this FE PR.
- `label` ∈ `mobile | home | work | other` (optional). The required-fields config (`/patients/discharge-config`)
  uses `phones`: stored configs were rewritten (`telefono`/`telCasa`/`telOficina`/`whatsapp` → one `phones`); the old
  names are still accepted on write until PR 2 and saved as `phones`. Missing → the same 400 as any required field
  (`code: PACIENTE_CAMPOS_OBLIGATORIOS`, `labelKey: 'pacientes.campos_obligatorios'`, the list in `campos`), which can
  now contain `phones`: map it to the phones label. On create, `phones` is missing when no number is sent; on edit only
  when the request empties the list (`phones: []`).
- Duplicate check (`POST /patients/duplicate-check`): takes `phones` (same shape as a save; sent = replaces the stored
  list for the check, not sent = the stored numbers are checked); old single fields deprecated. Match = same E.164
  number. Responses keep `phoneLast4`. A number still being typed is skipped, never a 400.
- Staff, center and supplier phones are stored in E.164 too; a value that is not a phone →
  `400 { code: PHONE_INVALID, labelKey: 'phone.invalid', field: 'phone', value }`. Format them for
  display (personal, centers' fiscal data, suppliers).
- The appointments range/day-list `phone` field stays (primary number, E.164 now, null if deceased).
- i18n keys to add (es + en): `patients.phoneInvalid`, `phone.invalid`.

### What the FE does
- Patient form (`components/clientes/paciente-form-model.ts`, `paciente-form-sheet.tsx`): a phone list: add, remove,
  mark primary, optional label, WhatsApp switch. Reuse `components/kit/phone-input.tsx` + `lib/forms/phone-mask.ts`
  (show `(787) 555-1234`, send what was typed).
- `lib/agenda/booking/sms-phones.ts` `qrPhoneUpdate`: send `phones` with the new number as primary (no
  `preferredPhone`).
- Displays that read `telefono`/`whatsapp` (list in the BE plan's inventory: `app/(app)/patients/page.tsx:153`,
  `patients/[id]/layout.tsx:315-316`, `components/appointments-booking/patient-card.tsx:42`,
  `components/appointments-booking/whos-calling-panel.tsx:108`, `components/facturacion/venta-general.tsx`,
  `components/frontdesk/frontdesk-search-bar.tsx`, `components/patient-desk/therapy-booking-form.tsx`,
  `agenda/therapy-day-*`, `appointments-day/*`, `lib/appointments-day/*`, `lib/agenda/booking/booking-result.ts`):
  show the primary formatted; the file view shows all numbers with labels.
- `lib/api/pacientes.ts`, `lib/patients/duplicate-guard.ts`, `lib/patients/guard-test-form.ts`,
  `components/clientes/config-alta-admin.tsx`, `lib/pacientes/patient-form-missing.ts`: new shapes (the duplicate
  check sends the same `phones` as the save; the config screen offers `phones` instead of the four old names).
- Show `PATIENT_PHONE_INVALID` on the entry `index` points at (a field error, not a toast). `index` and `value` travel
  next to the code, not under `details`: the BE error filter drops `details` from a domain error (cmr-be 822c3073).
- Line numbers above were taken on 15-dec-2026 (cmr-fe main 074ceb17); re-check them before editing.
- Tests in `lib/` (rule 5): the list rules the form uses (one primary, add/remove, what counts as missing).

### Order
Backend PR 1 (#908) first: it accepts the old `phone`/`whatsapp`/`homePhone`/`officePhone` and still returns
`phone` until PR 2, so today's FE keeps working. Run `npm run gen:api` after it is deployed, then this FE PR, then
backend PR 2.


## PR 2 — One call center, no center picker

Backend: cmr-be `docs/specs/callcenter-redesign.md` §2, plan `docs/plans/callcenter-redesign-2-one-call-center.md`
(PR 2). Owner decision, 15-dec-2026: calls belong to the call center, not to a center.

### What changes in the API
Status: built on cmr-be `feat/one-call-center` (stacked on #908), 15-dec-2026: draft PR https://github.com/metadiego/cmr-be/pull/910, not merged. Until it is
deployed, build against a local backend on that branch.
- Call-center reads and MCP tools no longer take `centerIds` (sending it is now a 400: the DTOs refuse unknown keys);
  rows no longer carry `clinicId`/`clinicName` (calls, live panel, lines, `push-health`).
- **New 403**: a user holding the call-center key (`callcenter.read`, or the missed-calls keys on those routes) in NO
  center gets `403 { code: FORBIDDEN, labelKey: 'callcenter.no_access' }` instead of an empty list. Add the message to
  `messages/es.json` and `messages/en.json` (suggested: «No tienes acceso al call center en ningún centro.» /
  "You have no access to the call center in any center.") and show it like the other `labelKey` errors.
- Settings (`GET/PUT /callcenter/settings`): one set for the whole call center. `?centerId=` is still ACCEPTED and
  IGNORED, so PR 2a keeps working the day the backend deploys; stop sending it in PR 2b. The answer no longer has
  `centerId`. Two new keys, read and written like the others: `alertCenterId` (uuid of the center whose staff receive
  the "phone system silent" alert, or `null` = nobody; an unknown center is a 400 `callcenter.settings_invalid`;
  production starts with Bayamón) and `bookingWindowMinutes` (1..120, default 10). The PUT now also saves
  `missedLookbackDays` and `missedOperatorFunction` (the backend dropped them before).
- Channels (lines) are global: create/update/delete without a tenant center.
- Patient endpoints stop accepting `phone`/`whatsapp` and stop returning `phone` (end of PR 1's window): NOT in the
  branch yet. It is step 0 of backend PR 2 and goes in only after FE PR 1 (#189) is live and the production logs show
  no request still sending those fields.

### What the FE does
Corrected 15-dec-2026 after reading the backend in production: today's `GET/PUT /callcenter/settings` REQUIRE
`centerId` and refuse unknown keys, so only the lines part can ship before the backend PR. Two FE pieces:

- **PR 2a (now, cmr-fe `feat/callcenter-config-one-center`)**: `app/(app)/configuration/callcenter/page.tsx` loses
  `useCentroGate`/`CentroPicker`: the lines are one list, created/edited/removed with no center. The settings stay
  per center, with the center chosen inside the settings panel (segmented control, opens on the working center;
  `lib/comunicaciones/callcenter-settings-form.ts` `settingsCenter`). `lib/api/callcenter.ts`: the channel functions
  lose their center argument; the unused `clinicName`/`clinicId` fields go.
- **PR 2b (after backend PR 2 is live)**: settings without center (drop `CenterChoice`, `settingsCenter` and the
  `centerId` argument of `getCallcenterSettings`/`updateCallcenterSettings`, and `centerId` from the
  `CallcenterSettings` type); add the two new fields (center picker for `alertCenterId` with a "nobody" option =
  `null`, number 1..120 for `bookingWindowMinutes`), labels via i18n; the `callcenter.no_access` message above. Run
  `npm run gen:api` first.
  Estado 17-dic-2026: construido en `feat/callcenter-settings-one-center` (be#910 en producción desde el 17-dic 15:26Z).
  `missedLookbackDays`, `missedOperatorFunction` y `missedRankingOrder` siguen sin pantalla: van aparte.

### Order
PR 2a first (the current backend already answers it). Backend PR 2 must keep ACCEPTING `centerId` on settings (and
ignore it) so the FE in production keeps working the day it deploys; then PR 2b.


## PR 3 — Journeys, and "booked during this call"

Backend: cmr-be `docs/specs/callcenter-redesign.md` §3, plan `docs/plans/callcenter-redesign-3-facts-and-guesses.md`
(PR 3).

### What changes in the API
- Statistics: the top-level leg fields (`totals`, `byDirection`, `byChannel`, `byOperator`, `byHour`, `byOutcome`) are
  removed; everything is in `journeys`, which gains `byOperator` (who handled the journey, with `staffName`) and
  `byOutcome`.
- Calls list, journey sheet, today panel: same field names as today (`lineNumber`, `channel`, `status`, `outcome`,
  `appointmentId`, `patientId`, `journeyId`, `journeyRole`…). `appointmentId` is now set for journeys a PERSON booked
  too (operator books during the call or within `bookingWindowMinutes`), not only Marypili's.
- `POST /callcenter/calls/complete` is replaced by `POST /callcenter/calls/rebuild` (admin).
- The realtime `llamada` event carries the derived fields once the journey is built (a moment after the call arrives).

Estado 17-dic-2026: el backend está construido en cmr-be `feat/facts-and-guesses` (no mezclado). Comprobado en su
código: la respuesta de estadísticas deja arriba solo `from`, `to`, `zone`, `window`, `minCallsForRate`; todo lo demás
va en `journeys`, y `journeys.byOperator` trae `staffName`. Este PR (fe#191) ya muestra «Agendada en esta llamada» en
cualquier fila con `appointmentId` y no llama a `calls/complete`.

### What the FE does
- `components/comunicaciones/callcenter/callcenter-stats-section.tsx`: read `journeys.byOperator` (operator table,
  :103-119) and `journeys.byOutcome` (outcome card, :100); drop the fallbacks to the top level (:33-48).
- `callcenter-calls-table.tsx` (:152): show "Agendada en esta llamada" with a link to the appointment for any row with
  `appointmentId` (i18n key), not only Marypili's.
- Remove any call to `calls/complete`.

### Order
1. This FE PR first, reading `journeys.byOperator ?? byOperator` and `journeys.byOutcome ?? byOutcome`, so it works
   with the backend in production today.
2. The backend PR.
3. Once the backend is live, delete the two `?? …` fallbacks (one small FE commit; it is in `todo/README.md`).
