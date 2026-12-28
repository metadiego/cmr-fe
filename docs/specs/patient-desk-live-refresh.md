# Patient desk: refresh what changed, once

28-dec-2026. Frontend half. Backend half, which ships first: `cmr-be/docs/specs/patient-desk-board-load.md`.

## Why

Reception reports that `/boards/patient-desk` is slow. The production numbers are in the backend spec.

**Verified** (code at `origin/main` and production logs, 28-dec-2026):

- `usePatientDay` reloads the day, and `useServiceBoards` every board of the open patient, on **any** event of the
  center: another patient's session, an alert, a note.
- A second event while a reload is running starts another full reload; the first result is thrown away. In the logged
  wave the same boards were asked for again 2 s later, while the first requests were still waiting (5-8 s).
- `useCitaStream` skips hidden tabs only for its fallback poll. Live events reload hidden tabs too.
- The desk asks for the whole board of each service and keeps only the open patient's rows.

**Assumed:** the login that sent 190 of 325 board requests had several tabs or computers. Reception does not know. The
design does not depend on the answer.

## Goals

1. An event about another patient does not reload the open patient's boards.
2. While a reload is running, more events cause one more reload, not one each.
3. A hidden tab does not reload; it catches up when seen.
4. The desk asks only for the open patient's rows.

**Anti-goal:** a desk showing old data. In any doubt (an event with no patient, an unknown kind) it reloads.

## Non-goals

One shared live connection per tab (each screen part opens its own today); visual changes; changing the 400 ms wait
that groups events.

## Behaviour

### One reload at a time (`useResource.refresh`, every screen)

- `refresh()` during a load marks «once more»; when the load ends, successfully or not, it runs once more. The last
  reload always starts after the last request, so a person's own change is never missed.
- A load running for more than 10 s no longer holds the others back, and a refresh asked during it then runs.
- `reload()` and a change of `deps` start at once, as today.

### Hidden tabs (`useCitaStream`, every screen)

- With the tab hidden, an event does not call `onInvalidate`. `onEvent` still runs, so notices and toasts work.
- When the tab is seen again it reloads once, as today.
- The nursing panel is the exception (`whileHidden`): its alarm sounds from the data it loads, so it must ring in a
  hidden tab too.
- `onInvalidate` is told why: a live event, or a recovery (tab seen again, network back, poll). A recovery may have
  missed events, so it always reloads everything, whatever the events seen said.

### Which event reloads what (patient desk)

| Event (`entity`) | Day list and queue | Open patient's boards |
|---|---|---|
| `sesion`, `disponibilidad`, `factura`, `panel_notificacion` (a nurse accepting writes their name on the session) with `status.patientId` | Reload | Only if it is the open patient |
| The same without `patientId` | Reload | Reload |
| `cita` | Reload | No: a consultation is not a row of a service board |
| `personal` (a status change says who is free) | Only the queue | No |
| `alerta`, `nota_dia`, `pick_ticket`, `desk-list` | No | No |
| Any other, including `autoregistro` | Reload | Reload |

Reloading after the person's own action, on returning to the tab, or by the fallback poll always covers everything.
The single-service viewer (`ServiceBoardViewer`) shows all patients, so it reloads its board on every event that
can change a service board, whoever the patient is.

### Only the open patient's rows

`useServiceBoards` sends `patientIds` with the open patient. The viewer sends none. The «last good board» kept for
failed reloads is stored per patient too, so one patient's rows can never appear under another.

**Trade-off:** choosing another patient always asks for their boards, even when both have the same services (today that
case is reused). Each request is much smaller.

## Approaches considered

| Approach | Verdict |
|---|---|
| **Filter events, one reload at a time, only the open patient** | Chosen. Fewer requests with the same freshness |
| A longer wait between event and reload | Rejected. Every change appears later, and tabs still multiply the load |
| Apply the event's data to the row without reloading | Rejected for now. Numbers and balances come from the backend; copying those rules breaks the «thin client» rule |
| Ask staff to close tabs | Helps today; it is not a fix |
