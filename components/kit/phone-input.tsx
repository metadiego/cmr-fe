"use client";

import * as React from "react";

import { phoneDigits, formatPhoneMask, phoneMaskCursor } from "@/lib/forms/phone-mask";
import { Input } from "@/components/ui/input";

export interface PhoneInputProps
  extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode"> {
  /** Digits only (phoneDigits-clean) — the field's actual value, never the dashed display string. */
  value: string;
  onValueChange: (digits: string) => void;
}

// A phone field's ###-###-#### mask, shared by every phone input in the app (handoff
// .personal/handoff-autoregistro-telefono-con-mascara.md): dashes insert themselves while typing, a
// paste like "(787) 555-1234" or "+1 787 555 1234" normalizes the same way, and backspacing through a
// dash doesn't leave the cursor stranded. The pure digit/format logic lives in lib/forms/phone-mask.ts;
// this component only owns the controlled-input/cursor-position wiring, which needs a real DOM ref.
export function PhoneInput({ value, onValueChange, ...props }: PhoneInputProps) {
  const ref = React.useRef<HTMLInputElement>(null);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    const cursor = el.selectionStart ?? el.value.length;
    const digitsBeforeCursor = el.value.slice(0, cursor).replace(/\D/g, "").length;
    const nextDigits = phoneDigits(el.value);
    onValueChange(nextDigits);
    requestAnimationFrame(() => {
      if (!ref.current) return;
      const pos = phoneMaskCursor(formatPhoneMask(nextDigits), digitsBeforeCursor);
      ref.current.setSelectionRange(pos, pos);
    });
  }

  return (
    <Input
      {...props}
      ref={ref}
      type="tel"
      inputMode="numeric"
      autoComplete="tel"
      value={formatPhoneMask(value)}
      onChange={onChange}
    />
  );
}
