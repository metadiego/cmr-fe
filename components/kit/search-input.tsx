"use client";

import type { ComponentProps } from "react";

import { searchInputProps } from "@/lib/forms/search-input-props";
import { Input } from "@/components/ui/input";

// Use this, never the raw ui/Input, for a field that filters or looks up OUR OWN list: a product/
// patient/staff picker, a combobox, a list's toolbar search. It is the same Input with
// autoComplete="off" by default, so Chrome's saved form history never covers our own dropdown or
// result list (handoff-autocomplete-off-buscadores.md). Login and the patient record's own fields
// (name/phone/email) want the browser's autofill and must keep using Input directly.
export function SearchInput(props: ComponentProps<typeof Input>) {
  return <Input {...searchInputProps(props)} />;
}
