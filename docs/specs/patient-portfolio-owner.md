# FE hand-off: one owner per patient (portfolio owner)

> **For:** frontend (cmr-fe). **From:** BE (cmr-be). **Date:** 2026-11-28.
> **BE status:** LIVE in production since 28-nov-2026 (cmr-be #744). REST v1 + v2, MCP, RBAC
> `patients.portfolio.transfer`, per-center permission. Spec: `cmr-be/docs/specs/patient-portfolio-owner.md`.
> Plan of the FE work: `docs/plans/patient-portfolio-owner.md`.

## What changed, in one paragraph

Every patient has at most one **owner** (`portfolioOwnerId`): an active staff member, or nobody. An
ownerless patient is claimed by the first booking made on a **claim channel** of its center (default
call center + the call-center sheet; **front desk never claims**). Confirming, checking in, editing,
rescheduling and cancelling never change the owner. Deactivating a staff record releases their patients.
Whoever holds `patients.portfolio.transfer` can change or clear the owner at any time, with a written
note. Every change is kept in an append-only history.

## Breaking: renamed patient fields (regenerate `lib/api/schema.d.ts`)

| Before | Now | Meaning |
|---|---|---|
| `atendidoPor` | `portfolioOwnerId` | The current owner (staff id) or null. **Read-only**: create/update reject it (400). |
| `creadoPorPersonalId` | `acquiredByStaffId` | Who brought the patient in. Accepted on **create** only. |
| `creadoPorNombre` | `portfolioOwnerName` | The owner's name (was the acquirer's name). |
| — | `acquiredByName` | The acquirer's name. |

No live screen read the old fields (checked on `main` 28-nov-2026: only `schema.d.ts`). The board
column "Citado por" (`cita.citadoPor`) is computed by the BE and now shows the patient's owner.

## Endpoints

| Method | v1 / v2 | Permission | Body | Answer |
|---|---|---|---|---|
| `GET` | `/api/v1/pacientes/:id/cartera` · `/api/v2/patients/:id/portfolio` | `patients.read` (in the patient's center) | — | `{ patientId, ownerId, ownerName, history: [...] }` |
| `PUT` | `/api/v1/pacientes/:id/cartera` · `/api/v2/patients/:id/portfolio` | `patients.portfolio.transfer` (in the patient's center) | `{ ownerId: uuid \| null, note: string ≥ 10 }` | same as GET |
| `POST` | `/api/v1/pacientes/cartera/traspasar` · `/api/v2/patients/portfolio/transfer` | `patients.portfolio.transfer` | `{ fromStaffId, toStaffId: uuid \| null, note ≥ 10, centerIds?: uuid[] }` | `{ fromStaffId, toStaffId, moved }` |
| `PUT` | `/api/v1/centros/:id` (existing) | `centers.update` | `{ portfolioClaimChannels: ('callcenter'\|'webhook'\|'ia')[] }` (`frontdesk` → 400) | the center |

`history[]` rows: `{ id, createdAt, reason, note, previousOwnerId, previousOwnerName, newOwnerId,
newOwnerName, actorStaffId, actorName, sourceRef }`, newest first. `reason` is one of `first_booking`,
`manual`, `bulk_manual`, `owner_deactivated`, `merge`, `legacy_link`, `backfill`.

The old `POST /pacientes/:id/cartera/traspasar` is gone (replaced by the `PUT`). The bulk route kept
its path; its body changed (`dePersonalId/aPersonalId/motivo` → `fromStaffId/toStaffId/note`). No FE
code called either (checked on `main`).

**Errors** (`{ error: { code, labelKey, message } }`):

| code | HTTP | labelKey |
|---|---|---|
| `PORTFOLIO_NOTE_REQUIRED` | 400 | `patients.portfolio.note_required` |
| `PORTFOLIO_OWNER_INACTIVE` | 409 | `patients.portfolio.owner_inactive` |
| `PORTFOLIO_SAME_OWNER` | 409 | `patients.portfolio.same_owner` |
| `PORTFOLIO_CHANGED_MEANWHILE` | 409 | `patients.portfolio.changed_meanwhile` — someone else changed the owner first: reload |
| `PORTFOLIO_NO_CENTER` | 403 | `patients.portfolio.no_center` — no `patients.portfolio.transfer` in any of the `centerIds` asked for |
| `ACTION_REQUIRES_CONFIRMATION` | 428 | `confirmation.action.portfolioTransfer` — repeat with header `X-Confirm-Action: patients.portfolio.transfer` |

## What the FE should build

1. **Patient record, live screen (`/boards/patient-desk` → `components/patient-desk/patient-detail.tsx`):**
   an "Owner" field (name or "No owner") and a "History" list (from `GET …/portfolio`), reason as a
   translated label (`patients.portfolio.reason.<reason>`).
2. **Change owner** dialog, shown only with `patients.portfolio.transfer`: a staff picker (active only),
   "No owner" option, required note (≥ 10 chars), the 428 confirmation flow the FE already has.
3. **Move a whole portfolio** (staff admin): from / to (or nobody) / note / optional centers.
4. **Center settings:** "Channels that claim an ownerless patient" (multi-select of call center, sheet
   and IA; **front desk is not offered**, the API refuses it; default call center + sheet; empty = nobody
   claims).
5. **Booking:** keep sending `bookedByStaffId`; the BE ignores it for ownership on non-claim channels.
   **New:** the service-session bookings (`POST /api/v2/frontdesk/sessions` and
   `POST /api/v2/frontdesk/sessions/book-multiple`) now accept `channel` and `bookedByStaffId`, as
   appointments do. The call-center screens must send `channel: "callcenter"` there too, or a session
   booked for an ownerless patient claims nobody. Absent = front desk (never claims).
6. **Owner name on lists:** `portfolioOwnerName` is null when the owner is inactive (shown as "No
   owner"), like `GET …/portfolio`. `portfolioOwnerId` still holds the raw id.

i18n keys to add: `patients.portfolio.note_required`, `.owner_inactive`, `.same_owner`,
`.changed_meanwhile`, `.no_center`,
`patients.portfolio.reason.{first_booking,manual,bulk_manual,owner_deactivated,merge,legacy_link,backfill}`,
`confirmation.action.portfolioTransfer`.
