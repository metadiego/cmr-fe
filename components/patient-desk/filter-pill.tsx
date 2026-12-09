"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"

import { cn } from "@/lib/utils"

// One dismissible "filtering by X" chip, shared by patient-desk's service/consult-subtype/self-check-in
// filters — same shape, same clear-on-click behavior, just a different label and clear handler.
export function FilterPill({
  label,
  onClear,
  destructive,
}: {
  label: string
  onClear: () => void
  /** The "unattended in this service" variant reads as a warning, not a neutral filter. */
  destructive?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClear}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
        destructive ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
      )}
    >
      {label}
      <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
    </button>
  )
}
