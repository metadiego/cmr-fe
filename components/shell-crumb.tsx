"use client";

import * as React from "react";

// Breadcrumb for the app shell's top bar. The shell already names the menu section (the most specific
// sidebar entry matching the route); on a page BELOW that entry (e.g. /billing/invoices/new under
// "Facturación general") the section becomes a link back to it, and the page may add its own name as
// the last crumb by rendering <ShellCrumb label="…" />. This replaces in-page "← Back" links. A page
// nested deeper (a refund under its invoice) passes `parents`: the links between the section and it.
/** One link between the section and the page (e.g. the invoice a refund belongs to). */
export type ShellCrumbLink = { label: string; href: string };
/** `replacesTitle`: the crumb IS the page's name, so its own page header hides its title (no repeat). */
export type ShellCrumbValue = { label: string; replacesTitle: boolean; parents: ShellCrumbLink[] };
type Setter = (crumb: ShellCrumbValue | null) => void;
const ShellCrumbContext = React.createContext<Setter | null>(null);

export function ShellCrumbProvider({ onChange, children }: { onChange: Setter; children: React.ReactNode }) {
  return <ShellCrumbContext.Provider value={onChange}>{children}</ShellCrumbContext.Provider>;
}

/** Declares the current page's crumb in the top bar while mounted. Renders nothing. */
export function ShellCrumb({
  label,
  replacesTitle = false,
  parents,
}: {
  label: string;
  replacesTitle?: boolean;
  parents?: ShellCrumbLink[];
}) {
  const set = React.useContext(ShellCrumbContext);
  // Keyed by value, so a parent list rebuilt on every render does not loop the effect.
  const parentsKey = JSON.stringify(parents ?? []);
  React.useEffect(() => {
    if (!set) return;
    set({ label, replacesTitle, parents: JSON.parse(parentsKey) as ShellCrumbLink[] });
    return () => set(null);
  }, [set, label, replacesTitle, parentsKey]);
  return null;
}
