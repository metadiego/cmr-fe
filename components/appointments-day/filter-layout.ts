// The Citas filter row's sizing (owner, 01-dic-2026: every filter on one line, full width). From xl the
// row does not wrap and spans the page: each control starts at its usual width and grows by the same
// amount until the last one meets the right edge (or shrinks evenly, values truncating with …, when the
// page is narrow), while labels keep their size. Below xl the row wraps at the usual widths.
export const FILTER_ROW =
  "flex w-full flex-wrap items-center gap-x-3 gap-y-3 xl:flex-nowrap"
/** One label + control pair. */
export const FILTER_GROUP =
  "flex min-w-0 shrink items-center gap-2 xl:flex-auto"
export const FILTER_LABEL =
  "shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground"
/** A picker's trigger (select or dropdown button). */
export const FILTER_CONTROL = "w-44 min-w-20 shrink xl:grow"
