// Any field that filters or looks up OUR OWN list (patient/product/staff search, a list's toolbar
// filter, a combobox) must not let Chrome's saved form history cover the list it opens: the value
// typed into a product picker once comes back as a browser suggestion sitting on top of our own
// results next time (handoff-autocomplete-off-buscadores.md, Bayamón, 28-dic-2026). autoComplete
// defaults to "off" unless the caller explicitly asks for something else.
export function searchInputProps<P extends object>(props: P): P & { autoComplete: string } {
  const autoComplete = (props as { autoComplete?: string }).autoComplete ?? "off";
  return { ...props, autoComplete };
}
