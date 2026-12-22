"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { RequiredMark } from "./required-mark";

/**
 * Labelled form field: label (+ required mark), control, optional hint and error.
 * With `htmlFor`, the hint has id `${htmlFor}-hint` and the error `${htmlFor}-error`;
 * the caller links them from the control: `aria-invalid={!!error}` and `aria-describedby`.
 */
export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations("common.form");
  const hintId = htmlFor ? `${htmlFor}-hint` : undefined;
  const errorId = htmlFor ? `${htmlFor}-error` : undefined;
  // `data-field-label` lets the footer find and mark this field when it is missing (components/kit/
  // missing-marks.ts); `data-missing` is set there, only after the person pressed the button.
  return (
    <div data-field-label={label} className={cn("group/field space-y-1.5", MISSING_MARK, className)}>
      <Label htmlFor={htmlFor}>
        <span>
          {label}
          {required && <RequiredMark />}
        </span>
      </Label>
      {children}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="hidden text-xs text-destructive group-data-[missing=true]/field:block">{t("required")}</p>
      )}
    </div>
  );
}

/** Red border on the control of a field marked missing. Shared with local field pieces. */
export const MISSING_MARK =
  "[&[data-missing=true]_:is(input,textarea,select,[role=combobox],[data-slot=select-trigger])]:border-destructive";

/** General (non-field) error block above the footer; renders nothing when empty. */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  );
}
