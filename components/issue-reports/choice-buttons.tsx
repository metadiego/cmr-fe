"use client";

import * as React from "react";

/**
 * One choice among a few, each in its own box with a radio circle, so they read as separate options and
 * not as tabs (owner, 28-dec-2026). Native radios: arrow keys and screen readers work as usual.
 */
export function ChoiceButtons<V extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: ReadonlyArray<{ value: V; label: string }>;
  value: V | "";
  onChange: (value: V) => void;
  ariaLabel: string;
}) {
  const name = React.useId();
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="grid gap-2 sm:grid-cols-3 sm:gap-3">
      {options.map((o) => (
        <label
          key={o.value}
          className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border border-input bg-background px-3 text-sm transition-colors hover:bg-muted/50 has-checked:border-primary has-checked:bg-primary/5 has-checked:font-medium has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
            className="size-4 shrink-0 accent-primary outline-none"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
