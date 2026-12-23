"use client";

import { useId, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { canCloseForm } from "@/lib/forms/close";
import { footerState } from "@/lib/forms/missing";
import { shouldSubmitOnEnter } from "@/lib/forms/enter";
import { FormFooter, type FooterAction } from "./form-footer";

/** Props shared by FormDialog and FormSheet. */
export type FormShellProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Enter submits through this. With `actions`, make it the action you want Enter to trigger. */
  onSubmit: () => void | Promise<void>;
  /** Replaces the single submit button; all actions share missing/blocked/submitting. */
  actions?: FooterAction[];
  submitLabel?: string;
  submittingLabel?: string;
  cancelLabel?: string;
  submitting?: boolean;
  missing?: readonly string[];
  reason?: string | null;
  blocked?: boolean;
  extra?: ReactNode;
  /** A full-width notice at the top of the footer, always in view (e.g. why the save is blocked). */
  notice?: ReactNode;
  /** Replaces the whole «Para continuar, completa: …» sentence of the missing-fields hint. */
  missingText?: string;
  /** The form must be saved to go on: no X, no Cancel, and Esc / outside clicks do nothing. */
  required?: boolean;
};

/** Behaviour common to both shells: blocked close while submitting (always, if required), Enter to submit, footer. */
export function useFormShell(p: FormShellProps) {
  const t = useTranslations("common");
  const hintId = `${useId()}-hint`;
  const submitting = !!p.submitting;
  const actions = p.actions && p.actions.length > 0 ? p.actions : undefined;
  const blocked = !!p.blocked;
  const { disabled } = footerState({
    missing: p.missing,
    reason: p.reason,
    blocked,
    submitting,
  });

  const closable = canCloseForm({ submitting, required: p.required });
  const onOpenChange = (o: boolean) => {
    if (!o && !closable) return;
    p.onOpenChange(o);
  };
  // Radix content props that make Esc and outside clicks no-ops while the shell cannot close.
  const contentGuards = {
    onEscapeKeyDown: (e: Event) => !closable && e.preventDefault(),
    onPointerDownOutside: (e: Event) => !closable && e.preventDefault(),
    onInteractOutside: (e: Event) => !closable && e.preventDefault(),
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Portalled content (Select options, popovers, nested dialogs) bubbles through React but is not in the body.
    if (e.defaultPrevented || e.repeat || !e.currentTarget.contains(e.target as Node)) return;
    const el = e.target as HTMLElement;
    const ok = shouldSubmitOnEnter(
      {
        key: e.key,
        shiftKey: e.shiftKey,
        isComposing: e.nativeEvent.isComposing,
        keyCode: e.keyCode,
        targetTag: el.tagName,
        targetRole: el.getAttribute("role"),
        targetExpanded: el.getAttribute("aria-expanded") === "true",
      },
      disabled,
    );
    if (!ok) return;
    e.preventDefault();
    void p.onSubmit();
  };

  const footer = (
    <FormFooter
      className="shrink-0"
      hintId={hintId}
      primary={
        actions ?? {
          label: p.submitLabel ?? t("save"),
          onClick: () => void p.onSubmit(),
        }
      }
      missing={p.missing}
      reason={p.reason}
      blocked={blocked}
      submitting={submitting}
      submittingLabel={p.submittingLabel}
      onCancel={p.required ? undefined : () => onOpenChange(false)}
      cancelLabel={p.cancelLabel}
      extra={p.extra}
      notice={p.notice}
      missingText={p.missingText}
    />
  );

  return { onOpenChange, contentGuards, onKeyDown, footer, submitting, closable };
}
