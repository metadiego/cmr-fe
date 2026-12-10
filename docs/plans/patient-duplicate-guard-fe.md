# Patient duplicate guard + family links — FE implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]`.

**Goal:** the shared patient form warns about duplicates while typing and handles the three 409s; the
patient record shows a «Familia» panel; Configuración gets a relation-types catalog.

**Architecture:** all decisions live in pure helpers in `lib/patients/` (tested with `npm test`); the
components only render them. API calls go in two new `lib/api/` modules. The shared form
(`components/clientes/paciente-form-sheet.tsx`, ceiling 480, now 478) gets only a few lines of wiring: the
UI goes in a new component and a new hook.

**Spec:** `docs/specs/patient-duplicate-guard-handoff-fe.md` (BE spec:
`../cmr-be/docs/specs/patient-duplicate-guard.md`, BE PR metadiego/cmr-be#857).

## Global Constraints

- English for every identifier, file name, comment and i18n key; Spanish only in `messages/es.json` values.
  Every key lands in `es.json` and `en.json` in the same commit.
- Forms use the kit (CLAUDE.md rule 8): `FormDialog`/`FormSheet`, kit `Field`, `useSubmit`,
  `useDialogForm`, `useConfirm()`; no `confirm()`. A failed save never closes the form nor loses input.
- UI from the kit (rule 10): `Panel`, `RecordTable`, `EmptyState`/`ErrorState`/`LoadingPanel`,
  theme tokens only, sentence case, `tabular-nums` on records/counts, works at 375px.
- File ceilings: new files < 600 lines; `paciente-form-sheet.tsx` must stay ≤ 480 (lower the DEBT number
  if it shrinks). No new `DEBT` entry, no raised ceiling, no file added to `eslint/legacy-card-files.mjs`.
- Tests: `node --test` under `lib/**/*.test.ts` only. Test count never goes down.
- Gate for every task: `npm run typecheck && npm run lint && npm test` green.
- BE contract (v2, `apiFetch`):
  - `POST /patients/duplicate-check` body `{ firstName, lastName, dateOfBirth, sex, phone, whatsapp,
    homePhone, officePhone, patientId?, centerIds? }` → `{ matches, total }`.
  - match: `{ id, firstName, lastName, medicalRecordNumber, dateOfBirth, phoneLast4, rule, strength }`,
    `rule` ∈ `refuse | needs-family-link | warn-phone | warn-name`; at most 10, sorted; `total` = all.
  - `POST /patients`, `PUT /patients/:id` accept `acknowledgedPatientIds?: string[]` and
    `familyLinks?: { relatedPatientId, relationTypeId }[]`.
  - 409 body: `error: { code, message, labelKey, matches, total }` → in the FE it is `ApiError.data`
    (`client.ts` passes the whole `error` object as `data`). Codes `PATIENT_DUPLICATE`,
    `PATIENT_NEEDS_FAMILY_LINK`, `PATIENT_POSSIBLE_DUPLICATE`. In a 409 `total` = unresolved matches incl.
    non-blocking ones: never show it as «N left to confirm».
  - `GET /patients/:id/family[?centerIds=]` → `FamilyLinkView[]` `{ id, relationLabelKey, other: { id,
    firstName, lastName, medicalRecordNumber } | null, otherCenter }`; `POST /patients/:id/family`
    `{ relatedPatientId, relationTypeId }` (the relation of THIS patient to the other);
    `DELETE /patients/:id/family/:linkId`. Errors: 400/409 `PATIENT_FAMILY_LINK_INVALID`.
  - `GET /patients/relation-types` → `{ id, slug, labelKey, inverseSlug, active, sortOrder }[]`;
    `POST` `{ slug, labelKey, inverseSlug, sortOrder? }`, `PUT /:id` `{ labelKey?, inverseSlug?, active?,
    sortOrder? }` — permission `patients.config`. Read the BE DTO
    `../cmr-be/.worktrees/patient-guard/src/modules/pacientes/dto/patient-family.dto.ts` for exact fields.
- Relation labels: `t(labelKey)` from the catalogue (keys `patients.relation.child|parent|spouse|sibling|
  grandchild|grandparent|other`); a key with no translation shows the slug, never a raw key.

## Review Focus

1. Stale check response labelling the current input (debounce + key, like the record-number check).
2. Re-sending after a 409 must keep earlier acknowledgements and links (accumulate), and show only the
   matches that are still unresolved.
3. Edit mode: own patient never listed (send `patientId`); no check when nothing guarded changed.
4. Multi-center session with no active center: `centerIds` = the form's tenant; no check without one.
5. Family panel for a link to another center (`other` null): no name, no link, «paciente de otro centro».

---

### Task 1: API modules and pure guard logic

**Files:** create `lib/api/patient-duplicates.ts`, `lib/api/patient-family.ts`,
`lib/patients/duplicate-guard.ts`, `lib/patients/duplicate-guard.test.ts`; modify `lib/api/pacientes.ts`
only if the payload types need the two new fields.

**Produces:**
- `DuplicateMatch`, `DuplicateRule`, `DuplicateCheckInput`, `checkDuplicates(input, tenant?) →
  Promise<{ matches, total }>`.
- `FamilyLink`, `RelationType`, `listFamily(patientId, centerIds?)`, `addFamilyLink(patientId, body)`,
  `removeFamilyLink(patientId, linkId)`, `listRelationTypes()`, `createRelationType(body)`,
  `updateRelationType(id, body)`.
- `lib/patients/duplicate-guard.ts` (pure, no React):
  - `duplicateConflict(err: unknown) → { code: 'refused'|'needs-link'|'possible', matches, total } | null`
    (only `ApiError` 409 with one of the three codes and an array `matches`).
  - `duplicateCheckInput(form, patientId?) → DuplicateCheckInput | null` — null when first and last name
    are both blank AND every phone is blank (nothing to check). Maps the form fields used by
    `paciente-form-model.ts`.
  - `duplicateCheckKey(input, tenant) → string` — stable key for the debounce/stale guard.
  - `moreCount(total, shown) → number` — `max(0, total - shown)` for «y N más».
  - `GuardAnswers = { acknowledged: string[]; links: { relatedPatientId; relationTypeId }[] }`;
    `mergeAnswers(prev, next) → GuardAnswers` (union, no duplicate ids; a later link for the same
    patient replaces the earlier one); `guardPayload(answers) → { acknowledgedPatientIds?, familyLinks? }`
    (omit empty arrays).
  - `missingRelations(matches, links) → DuplicateMatch[]` — `needs-family-link` matches with no link.
- [ ] Write the tests first (each helper: happy path + the Review Focus edge it covers), watch them fail,
  implement, green. If `npm run gen:api` can run against the local BE of the BE worktree, regenerate the
  schema and use its types; otherwise hand-write the types in the API modules and say so in the report.
- [ ] Commit `feat(patients): API and pure logic for the duplicate guard and family links`.

### Task 2: Shared patient form — live check and the three 409 steps

**Files:** create `hooks/use-duplicate-check.ts`, `components/clientes/duplicate-guard-panel.tsx`;
modify `components/clientes/paciente-form-sheet.tsx` (≤ 480 lines), `messages/es.json`, `messages/en.json`.

- Live check: hook debounced 400 ms, keyed by `duplicateCheckKey`, stale responses ignored, failures
  silent (the BE re-checks on save); `centerIds: [tenant]` when the session has no active center; edit
  mode sends `patientId`. Shows the matches under the contact section, before saving: each row name,
  record, birth date (`parseDayUTC` + day format), «…1234» phone, and a rule tone (refuse = destructive,
  needs-link / warn = warning); «y N más» from `moreCount`.
- On save the form sends `guardPayload(answers)`. In `onError`, `duplicateConflict(err)` → set the
  panel state and return true (no toast, form stays open):
  - `refused`: destructive alert; per match **Abrir ficha** (link `/patients/:id`, new tab) and
    **Usar este paciente** (fetch `getPaciente(id)` then `onSaved(existing)` + close: in booking contexts it
    picks the existing patient; ruling of this plan). Help text: add JR/SR or the second name.
  - `needs-link`: per match a relation `Select` (catalogue, active only, `sortOrder`); the save is
    `blocked` with a reason while `missingRelations` is non-empty; saving re-sends with the links merged.
  - `possible`: list + **Es otra persona, guardar** (merges all shown ids into `acknowledged`, re-submits)
    and per row **Abrir ficha**; on `warn-phone` rows an optional relation select (adds a link instead).
  - A new 409 replaces the shown list with the new matches; answers accumulate (`mergeAnswers`).
  - Answers and panel reset when the form closes or reopens, and when name/phones change after a 409
    (the old acknowledgements stay valid server-side, keep them; only the shown 409 panel clears).
- [ ] Logic changes go in `lib/patients/duplicate-guard.ts` with tests first; commit
  `feat(patients): duplicate check and guard steps in the shared patient form`.

### Task 3: «Familia» panel on the patient record

**Files:** create `components/clientes/ficha-family.tsx` (+ `ficha-family-add-dialog.tsx` if needed);
modify `app/(app)/patients/[id]/layout.tsx` (next to `FichaPortfolioOwner`, same centerId), messages.

- `Panel` titled «Familia»; rows «Madre · MARÍA RIVERA · récord 1234» with a link to the other record;
  `otherCenter` → «paciente de otro centro», no name, no link. Empty state names what is missing.
- Header action **Añadir familiar** (`patients.update`): `FormDialog` with the existing patient search
  (reuse the search used by `components/citas/patient-picker-with-create.tsx`; never a second search
  pipeline), a relation select (the relation of THIS patient to the other), and a link «Catálogo» to
  `/configuration/relation-types` for `patients.config`. `PATIENT_FAMILY_LINK_INVALID` shows its
  `labelKey` message in the dialog, which stays open.
- Row ⋯ menu **Quitar** with `useConfirm()`; reload after add/remove. Loading/error states from the kit.
- [ ] Commit `feat(patients): family panel on the patient record`.

### Task 4: Configuración › Relaciones familiares

**Files:** create `app/(app)/configuration/relation-types/page.tsx` (copy the shape of
`app/(app)/configuration/priority-flags/page.tsx`: list, create, edit, activate/deactivate, no delete);
modify `lib/nav/manifest.ts` (FE-side key like `config-prioridad-flags`, with the same comment that the BE
has no `menu_items` row yet), messages.

- Fields: slug (create only), label key, inverse slug (select of existing slugs), sort order, active.
  The list shows the translated label beside the key.
- [ ] Commit `feat(configuration): relation types catalog screen`.

## Not in this plan

- Browser screenshots: the endpoints exist only in the BE PR, and a real login cannot reach a local BE
  with prod staff data. Seen-in-browser check = after the BE deploy, on the Vercel preview (todo).
