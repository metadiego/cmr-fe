// The supervision dashboard's dialog must fill the ENTIRE viewport (owner feedback, 16-dic-2026,
// handoff-perdidas-supervision-pantalla-completa.md: "NO es cómoda" — it rendered as a narrow ~870px
// panel). The base `DialogContent` (components/ui/dialog.tsx) ships `sm:max-w-md`: a bare `max-w-none`
// cannot win that at a >=640px viewport, since a prefixed Tailwind variant wins the cascade over an
// unprefixed utility of the same property regardless of class order (the exact bug already fixed once
// in this file's sibling dialog, commit b1282fc4 — `sm:max-w-6xl`, not `max-w-6xl`). Extracted to a
// constant, rather than inlined in the component, so a `lib/` test can guard it never regresses.
export const SUPERVISION_DIALOG_CLASS =
  "fixed inset-0 top-0 left-0 flex h-screen w-screen max-w-none sm:max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0";
