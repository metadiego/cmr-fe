"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { useTranslations } from "next-intl";

import { footerState } from "@/lib/forms/missing";
import { cn } from "@/lib/utils";

/** What is missing (or why submit is blocked), above the footer buttons. Amber, full width, normal
 *  text: a grey `text-xs` line in a corner was invisible (Bayamón, 22-dic-2026). After a press with
 *  fields missing (`attempted`), it leads with «Completa lo marcado para continuar». */
export function MissingHint({
  id,
  missing,
  reason,
  blocked,
  attempted,
  missingText,
}: {
  id: string;
  missing?: readonly string[];
  reason?: string | null;
  blocked?: boolean;
  attempted?: boolean;
  /** One sentence that replaces «Para continuar, completa: …» (e.g. a choice, where field names read oddly). */
  missingText?: string;
}) {
  const t = useTranslations("common.form");
  const { hint } = footerState({ missing, reason, blocked });
  if (!hint) return null;
  return (
    <div
      id={id}
      // FormDialog tightens the space above its footer while this box shows (owner, 23-dec).
      data-missing-hint=""
      role={attempted ? "alert" : undefined}
      className={cn(
        "flex w-full items-start gap-2 rounded-lg border border-warning/40 bg-warning px-3 py-2 text-left text-sm text-warning-foreground",
      )}
    >
      <HugeiconsIcon icon={Alert02Icon} className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {hint.kind === "missing" && missingText ? (
          missingText
        ) : hint.kind === "missing" ? (
          <>
            {attempted && <span className="block font-medium">{t("fixFirst")}</span>}
            {`${t("missingPrefix")} ${hint.items.join(" · ")}`}
          </>
        ) : (
          hint.text
        )}
      </span>
    </div>
  );
}
