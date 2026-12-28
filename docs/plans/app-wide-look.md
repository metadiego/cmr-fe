# Plan — App-wide look (spec: `docs/specs/app-wide-look.md`)

1. Day page → redirect to `/scheduling/booked`; delete the two day views and what only they used.
2. Personal appearance page out; profile photo in the avatar menu.
3. `/configuration/appearance`: system look + business settings per center; no overrides, no lock.
4. `/admin` Theme tab out.
5. Column editor: board layout only, behind `tablero.config`; density per device out.
6. Report dialogs: column choice lives while the dialog is open.
7. `lib/api/preferences.ts`, i18n (es + en), lint lists shrink. Typecheck, lint, tests, build, browser look.

Release order: cmr-be first, then cmr-fe right after.
