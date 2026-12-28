# Patient Desk Live Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the patient desk reload only what an event changed, one reload at a time, and only in a visible tab.

**Architecture:** The decisions live in small pure modules under `lib/`, where the test runner executes them; the shared hooks (`useResource`, `useCitaStream`) and `usePatientDay` call them. The board request carries the open patient's id.

**Tech Stack:** Next.js 16, React 19, TypeScript, `node --test`.

**Spec:** `docs/specs/patient-desk-live-refresh.md`

## Global Constraints

- Branch `perf/patient-desk-live-refresh`, worktree `cmr-fe/.worktrees/patient-desk-live-refresh` (run `npm ci` first).
- **Merge only after** cmr-be `perf/patient-desk-board-load` is live: an older API may reject `patientIds`.
- Tests only run from `lib/**/*.test.ts`. Node 22. Run one file with `node --test --experimental-strip-types <file>`.
- `patient-desk.tsx` has 593 lines and its ceiling is 600. English code; no new user-facing text.
- Stale-load limit: 10 s. Event wait: 400 ms, unchanged.

## Review Focus

- A person's own change made while a reload runs: the final screen includes it (Task 1).
- A request that never answers: later refreshes still work (Task 1).
- Changing patient while boards load: never another patient's rows (Task 4).
- An event with no patient id: the boards reload (Task 3).
- Events for the open patient while the tab is hidden: they show on return (Tasks 2 and 3).

---

### Task 1: One reload at a time

**Files:**
- Create: `lib/async/refresh-gate.ts`, `lib/async/refresh-gate.test.ts`
- Modify: `hooks/use-resource.ts`

**Interfaces:**
- Produces: `createRefreshGate(opts?: { staleAfterMs?: number; now?: () => number }): RefreshGate`, default 10000
- Produces: `interface RefreshGate { request(): boolean; started(): number; settled(token: number): boolean }`. `request` → true means start now, false means it is queued. `started` returns the load's token and clears the queue. `settled` → true means run once more; an old token always gives false.

- [ ] **Step 1: Write the failing tests:**
  - `idle: request starts now` → `true`.
  - `five requests during a load run once more`: all return `false`; `settled(token)` → `true`; after the next `started`, `settled` → `false`.
  - `a settled load with nothing queued does not run again` → `false`.
  - `a load older than 10 s does not hold others`: at 10001 ms, `request()` → `true`.
  - `an old load settling late changes nothing`: `t1 = started()`, `t2 = started()`, `settled(t1)` → `false`, and `request()` is still `false`.
- [ ] **Step 2:** Run the file. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the gate.
- [ ] **Step 4: Use it in `useResource`.** One gate per hook (lazy `useState`). The effect calls `started()` before the fetch and `settled(token)` after success or failure, only while `active`; on `true` it increases `nonce`. `refresh()` increases `nonce` only when `request()` is true. `reload()` does not ask the gate.
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 6:** Commit `perf(resource): one refresh at a time, one more if asked meanwhile`.

### Task 2: Hidden tabs and events that change nothing

**Files:**
- Create: `lib/api/live-refresh.ts`, `lib/api/live-refresh.test.ts`
- Modify: `hooks/use-cita-stream.ts`, `hooks/use-therapy-queue.ts`

**Interfaces:**
- Produces: `NOT_ABOUT_THE_DAY: ReadonlySet<string>` = `alerta`, `panel_notificacion`, `nota_dia`, `personal`, `pick_ticket`, `desk-list`
- Produces: `eventRefreshes(e: { entity: string }, opts: { only?: string; ignore?: ReadonlySet<string>; visible: boolean }): boolean`
- Produces: `useCitaStream` option `ignoreEntities?: ReadonlySet<string>`

- [ ] **Step 1: Write the failing tests:** visible `sesion` → true; hidden `sesion` → false; `only: "cita"` with `sesion` → false; `alerta` with `ignore: NOT_ABOUT_THE_DAY` → false; an unknown entity with the same `ignore` → true.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement and use it** in `useCitaStream`. Keep the order: the `entidad` filter, then `onEvent` (also when hidden or ignored), then `scheduleInvalidate` only if `eventRefreshes`. When the 400 ms timer fires in a tab that is now hidden, skip it: `onVisible` already reloads. `useTherapyQueue` passes `NOT_ABOUT_THE_DAY`.
- [ ] **Step 4: Check by hand** with `npm run dev` that these still update when visible and catch up on return: call center, right now, nursing panel, booking availability (it collects dates in `onEvent`).
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 6:** Commit `perf(live): hidden tabs wait, and unrelated events do not reload`.

### Task 3: Only events of the open patient reload their boards

**Files:**
- Create: `lib/frontdesk/board-event.ts`, `lib/frontdesk/board-event.test.ts`
- Modify: `lib/api/citas-stream.ts` (`status.patientId?: string`), `hooks/use-patient-day.ts`, `components/patient-desk/patient-desk.tsx:113,279-290`

**Interfaces:**
- Consumes: `NOT_ABOUT_THE_DAY`, `ignoreEntities` (Task 2)
- Produces: `touchesBoardsOf(e: { entity: string; status?: { patientId?: string } }, patientId: string | null): boolean`. `patientId` null = all patients on screen (the viewer).
- Produces: `usePatientDay(centerId, date, onAutoregistro?, onDeskList?, openPatient?: React.RefObject<string | null>)`

- [ ] **Step 1: Write the failing tests**, one per row of the spec's table: `sesion`, `disponibilidad` and `factura` of the open patient → true, of another → false, without `patientId` → true; `cita` → false; each `NOT_ABOUT_THE_DAY` entity → false; `autoregistro` and an unknown entity → true; `patientId` null with `sesion` of anyone → true.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement** `touchesBoardsOf`.
- [ ] **Step 4: Use it in `usePatientDay`.** `onEvent` always runs now; besides the two callbacks it sets two refs: `sawEvent`, and `boardsTouched` when `touchesBoardsOf`. `onInvalidate` reloads sessions and consultations, and increases `refreshTick` if `boardsTouched` or if `sawEvent` is false (return to the tab, network back, poll); then it clears both refs. The public `refresh` always increases `refreshTick`. Pass `ignoreEntities: NOT_ABOUT_THE_DAY`.
- [ ] **Step 5:** In `patient-desk.tsx`, create the ref before `usePatientDay` and set it in an effect from `effectiveSelected`. Stay under 600 lines.
- [ ] **Step 6:** Run `npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 7:** Commit `perf(patient-desk): other patients' events leave the open boards alone`.

### Task 4: Ask only for the open patient

**Files:**
- Create: `lib/frontdesk/board-request.ts`, `lib/frontdesk/board-request.test.ts`
- Modify: `lib/api/frontdesk.ts:273-286`, `hooks/use-patient-day.ts` (`useServiceBoards`), `patient-desk.tsx:285-290`, `components/frontdesk/service-board-viewer.tsx:42`

**Interfaces:**
- Produces: `boardQuery(p: { service: string; date: string; from?: string; to?: string; patientIds?: string[] }): string`
- Produces: `boardKey(centerId: string, date: string, slug: string, patientId: string | null): string`
- Produces: `getFrontdeskTablero(servicio, fecha, centroId?, rango?, patientIds?: string[])`
- Produces: `useServiceBoards(centerId, date, slugs, refreshTick, patientId: string | null)`

- [ ] **Step 1: Write the failing tests:** without patients the query is exactly `service=laser&date=2026-12-28`; with two, `patientIds` is `a,b` once decoded; an empty array adds no `patientIds`; a range adds `from` and `to`; `boardKey` differs between two patients and between a patient and null.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement and use them.** `patientId` joins the `useResource` deps and the last-good key. The desk passes `effectiveSelected`; the viewer passes `null`.
- [ ] **Step 4:** Run `npm test && npm run typecheck && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit `perf(patient-desk): ask for the open patient's rows only`.

### Task 5: Prove it and release

- [ ] **Step 1: In a real browser**, with a local API and synthetic data, two tabs on the desk with different patients open. Watch the Network panel:

| Action | Expected |
|---|---|
| Mark patient A present from a third tab | A's visible tab asks for A's boards once or twice; B's tab asks for none of its boards |
| The same with A's tab hidden | No requests until it is seen; then the change shows |
| Mark three sessions quickly | At most two reloads per board, and the last state shows |
| Change patient while boards load | Only the new patient's rows |
| Attend a session, then take a payment | Number, balance and invoice state update without F5 |
| Open one service's viewer | All its patients, updating live |

- [ ] **Step 2:** Open the PR. The owner merges it after the backend is live and healthy.
- [ ] **Step 3:** Next working morning, run the check in `cmr-app/todo/README.md` («Patient desk speed») and compare board requests per minute with 28-dec (325 in 7 minutes).
