import type { IconSvgElement } from "@hugeicons/react";
import { PillIcon, Tag01Icon, TestTube01Icon, Image01Icon, Clock01Icon, Alert02Icon, UserCheck01Icon } from "@hugeicons/core-free-icons";

// Desk lists are DATA (cmr-be #804): the catalog can add a new list (new slug/icon/color) without a
// FE deploy. These two small registries translate the BE's plain-string `icon`/`color` into an actual
// component/class — an unknown string (a list type this FE hasn't been taught yet) falls back to a
// generic tag icon and a neutral tone instead of rendering nothing or crashing. The *_KEYS arrays back
// the catalog admin's Select — same pattern as lib/pacientes/priority-flags.ts's own icon/color keys.
const ICONS: Record<string, IconSvgElement> = {
  pill: PillIcon,
  testTube: TestTube01Icon,
  image: Image01Icon,
  clock: Clock01Icon,
  alert: Alert02Icon,
  userCheck: UserCheck01Icon,
};

export const DESK_LIST_ICON_KEYS: string[] = Object.keys(ICONS);

export function deskListIcon(name: string): IconSvgElement {
  return ICONS[name] ?? Tag01Icon;
}

// Discreet, icon-only tints (the handoff's own word: "tenue") — not fills, so this never collides
// with CLAUDE.md rule 10's ban on raw palette BACKGROUNDS; a user-assigned categorical color (like a
// calendar's event colors) is a different case from a one-off UI mood color.
const COLOR_CLASSES: Record<string, string> = {
  violet: "text-violet-500",
  blue: "text-info",
  green: "text-success",
  amber: "text-warning",
  red: "text-destructive",
  slate: "text-muted-foreground",
};

export const DESK_LIST_COLOR_KEYS: string[] = Object.keys(COLOR_CLASSES);

export function deskListColorClass(name: string): string {
  return COLOR_CLASSES[name] ?? "text-muted-foreground";
}
