/**
 * Whether a form shell may close right now. A shell is closable unless it is saving, or the form is
 * `required` (an answer must be saved before going on, e.g. the booking-source question).
 */
export function canCloseForm({ submitting, required }: { submitting?: boolean; required?: boolean }): boolean {
  return !submitting && !required;
}
