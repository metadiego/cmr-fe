// «Monitores del kardex» per center (cmr-be #939, kardex-monitor-de-infiltraciones-handoff-fe.md):
// center preference `inventory.kardexMonitors`. Pure, tested. The PUT stores the WHOLE center layer,
// so writes merge into it and keep every other key.

export type KardexMonitorConfig = {
  productId: string;
  slug: string;
  name: string;
  /** null = any composite product. */
  compositeProductIds: string[] | null;
};

/** The configured monitors in a center layer; anything malformed is skipped, never thrown. */
export function readKardexMonitors(layer: { inventory?: { kardexMonitors?: unknown } } | null | undefined): KardexMonitorConfig[] {
  const raw = layer?.inventory?.kardexMonitors;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((m) => {
    if (!m || typeof m !== "object") return [];
    const o = m as Record<string, unknown>;
    if (typeof o.productId !== "string" || typeof o.slug !== "string") return [];
    const ids = Array.isArray(o.compositeProductIds) ? o.compositeProductIds.filter((x): x is string => typeof x === "string") : null;
    return [{ productId: o.productId, slug: o.slug, name: typeof o.name === "string" ? o.name : "", compositeProductIds: ids && ids.length ? ids : null }];
  });
}

/** The layer with `inventory.kardexMonitors` replaced; every other key (and other `inventory` keys) kept. */
export function withKardexMonitors<T extends { inventory?: Record<string, unknown> }>(layer: T, monitors: readonly KardexMonitorConfig[]): T {
  return { ...layer, inventory: { ...(layer.inventory ?? {}), kardexMonitors: monitors.map((m) => ({ ...m })) } };
}

/** A slug as data: lowercase letters, digits and underscores. */
export function monitorSlug(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9_]+/g, "_");
}

/** Why a monitor cannot be saved (text only, the form disables on `missing`): the same product +
 *  slug twice would be two monitors the BE cannot tell apart. */
export function monitorDuplicate(all: readonly KardexMonitorConfig[], m: KardexMonitorConfig, editingIndex: number | null): boolean {
  return all.some((x, i) => i !== editingIndex && x.productId === m.productId && x.slug === m.slug);
}

/** A monitor's total is «estimated» only when every row is (cmr-be #940); no rows → not estimated. */
export function monitorAllEstimated(rows: readonly { estimated?: boolean }[]): boolean {
  return rows.length > 0 && rows.every((r) => r.estimated === true);
}

/** A value shown as text whatever shape it arrives in: a string, a number, or an object with a
 *  `name`/`displayName` (the v2 layer has turned flat names into objects before). Never throws. */
export function monitorText(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const n = o.name ?? o.displayName ?? o.nombre;
    return typeof n === "string" && n ? n : null;
  }
  return null;
}
