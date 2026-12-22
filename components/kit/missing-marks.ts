// Marking what is missing on screen (pie-de-formulario-campos-que-faltan-visibles.md). Works for the
// shells and for a FormFooter used on its own: fields are found by their label in the DOM
// (`data-field-label`, set by the kit Field and by local field pieces that opt in), inside the nearest
// dialog / sheet / form around the footer. Only attributes are touched; React owns everything else.

const SCOPE = '[role="dialog"], form, [data-form-scope]';
const FOCUSABLE = 'input:not([type="hidden"]), textarea, select, button, [role="combobox"], [tabindex]:not([tabindex="-1"])';

function scopeOf(from: HTMLElement | null): ParentNode {
  return (from?.closest(SCOPE) as HTMLElement | null) ?? document;
}

function fieldsOf(scope: ParentNode): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-field-label]"));
}

/** Set (or clear) the missing mark on every labelled field in the footer's scope. */
export function syncMissingMarks(from: HTMLElement | null, missing: readonly string[], on: boolean): void {
  for (const el of fieldsOf(scopeOf(from))) {
    const hit = on && missing.includes(el.dataset.fieldLabel ?? "");
    if (hit) el.dataset.missing = "true";
    else delete el.dataset.missing;
    const control = el.querySelector<HTMLElement>(FOCUSABLE);
    if (control) {
      if (hit) control.setAttribute("aria-invalid", "true");
      else if (control.dataset.markedInvalid !== undefined) control.removeAttribute("aria-invalid");
      if (hit) control.dataset.markedInvalid = "";
      else delete control.dataset.markedInvalid;
    }
  }
}

/** Scroll to and focus the first missing field, in on-screen order. False when none is found. */
export function focusFirstMissing(from: HTMLElement | null, missing: readonly string[]): boolean {
  const first = fieldsOf(scopeOf(from)).find((el) => missing.includes(el.dataset.fieldLabel ?? ""));
  if (!first) return false;
  first.scrollIntoView({ block: "center", behavior: "smooth" });
  first.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
  return true;
}
