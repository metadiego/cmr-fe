"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { footerClick, footerState } from "@/lib/forms/missing";
import { MissingHint } from "./missing-hint";
import { focusFirstMissing, syncMissingMarks } from "./missing-marks";

export type FooterAction = {
  label: string;
  /** Wrap `submit`, never pass it directly: it is called with no arguments. */
  onClick: () => void | Promise<void>;
  variant?: React.ComponentProps<typeof Button>["variant"];
  /** When any action sets `busy`, only those show the submitting label. */
  busy?: boolean;
};

/** Hint in the buttons' row (owner, 24-dic-2026), on its own line only when both do not fit.
 *  Primaries are natively disabled only while saving or `blocked`; with fields
 *  `missing` they look disabled but a press marks the missing fields and focuses the first one
 *  (pie-de-formulario-campos-que-faltan-visibles.md) — never a silent dead button. */
export function FormFooter({
  primary,
  missing,
  reason,
  blocked,
  submitting,
  submittingLabel,
  onCancel,
  cancelLabel,
  extra,
  notice,
  missingText,
  hintId,
  className,
}: {
  primary: FooterAction | FooterAction[];
  missing?: readonly string[];
  reason?: string | null;
  blocked?: boolean;
  submitting?: boolean;
  submittingLabel?: string;
  onCancel?: () => void;
  cancelLabel?: string;
  extra?: ReactNode;
  /** Full-width notice above the hint and the buttons (stays in view while the body scrolls). */
  notice?: ReactNode;
  /** Replaces the whole «Para continuar, completa: …» sentence (see MissingHint). */
  missingText?: string;
  /** Set when the caller needs to know the hint id; generated otherwise. */
  hintId?: string;
  className?: string;
}) {
  const t = useTranslations("common");
  const generated = useId();
  const id = hintId ?? `${generated}-hint`;
  const { disabled, hint } = footerState({
    missing,
    reason,
    blocked,
    submitting,
  });
  const actions = Array.isArray(primary) ? primary : [primary];
  const anyBusy = actions.some((a) => a.busy);
  const rootRef = useRef<HTMLDivElement>(null);
  const [attempted, setAttempted] = useState(false);
  const missingKey = (missing ?? []).join("\u0000");

  // Keep the marks in step with what is still missing once the person has pressed the button.
  useEffect(() => {
    syncMissingMarks(rootRef.current, missing ?? [], attempted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempted, missingKey]);

  function press(a: FooterAction) {
    const outcome = footerClick({ missing, blocked, submitting });
    if (outcome === "submit") return void a.onClick();
    if (outcome === "reveal") {
      setAttempted(true);
      syncMissingMarks(rootRef.current, missing ?? [], true);
      focusFirstMissing(rootRef.current, missing ?? []);
    }
  }
  const nativeDisabled = !!submitting || !!blocked;

  return (
    <div ref={rootRef} className={cn("flex flex-col gap-2", className)}>
      {notice}
      <div className="group/actions flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        {hint && (
          // order-last = on top in the phone's reversed column. A footer summary keeps the left side, so
          // the hint then sits beside the buttons.
          <div className="order-last min-w-0 sm:order-none sm:flex-1 sm:basis-52 sm:group-has-[[data-footer-summary]]/actions:max-w-1/2 sm:group-has-[[data-footer-summary]]/actions:flex-none sm:group-has-[[data-footer-summary]]/actions:basis-auto">
            <MissingHint id={id} missing={missing} reason={reason} blocked={blocked} attempted={attempted} missingText={missingText} />
          </div>
        )}
        {extra}
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
            {cancelLabel ?? t("cancel")}
          </Button>
        )}
        {actions.map((a) => (
          <Button
            key={a.label}
            type="button"
            variant={a.variant}
            onClick={() => press(a)}
            disabled={nativeDisabled}
            aria-disabled={disabled || undefined}
            className={cn(disabled && !nativeDisabled && "opacity-50")}
            aria-describedby={hint ? id : undefined}
          >
            {submitting && (anyBusy ? a.busy : true) ? (submittingLabel ?? t("saving")) : a.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
