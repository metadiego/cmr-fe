"use client"

import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import { Invoice03Icon } from "@hugeicons/core-free-icons"

import { Tooltip } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

// «Pacientes sin factura» chip (cmr-be #889, handoff-chip-presentes-sin-factura.md): same mini
// chip+bubble shape as DeskListBubble/SelfCheckInQrButton, but it never disappears at 0 (dimmed
// instead) — there being nobody to chase right now is itself worth seeing, not something to hide.
export function NoInvoiceChip({ count, active, onToggle }: { count: number; active: boolean; onToggle: () => void }) {
  const t = useTranslations("patientDesk")
  const label = t("noInvoiceChip")
  return (
    <Tooltip content={label}>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={active}
        aria-label={label}
        title={label}
        className={cn(
          "relative inline-flex size-8 items-center justify-center rounded-md border shadow-xs",
          active ? "border-primary bg-primary/10" : "border-input bg-card hover:bg-muted/50",
          count === 0 && !active && "opacity-50",
        )}
      >
        <HugeiconsIcon icon={Invoice03Icon} className="size-4" />
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {count}
          </span>
        )}
      </button>
    </Tooltip>
  )
}
