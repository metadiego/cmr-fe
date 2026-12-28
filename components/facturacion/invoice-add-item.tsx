"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { type Producto } from "@/lib/api/facturas";
import { listCatalogoPrecios } from "@/lib/api/precios";
import { listColumnasFacturacion, type ColumnaFacturacion } from "@/lib/api/facturacion-config";
import { useResource } from "@/hooks/use-resource";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/kit/search-input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ProductOptionsSkeleton } from "@/components/facturacion/invoice-detail-skeleton";
import { Field } from "@/components/kit/field";
import { MissingHint } from "@/components/kit/missing-hint";
import { isPackageLine, packageUnits } from "@/lib/facturacion/package-units";
import { defaultSessionsForLine, sessionsToSend } from "@/lib/facturacion/sessions-per-unit";
import { sessionsMismatch } from "@/lib/facturacion/sessions-mismatch";
import { addLineMissing } from "@/lib/facturacion/add-line-missing";
import { footerState } from "@/lib/forms/missing";

// Extracted from app/(app)/billing/invoices/[id]/page.tsx (its line ceiling only goes down).

// Combobox de línea CON BÚSQUEDA server-side (SKU y nombre) — antes era un Select que solo ofrecía 100
// artículos y no buscaba, dejando fuera lo que no cayera en esos 100 (imposible de facturar en pantalla).
// Vacío = «lo más usado» (la carga inicial); al teclear (250 ms) busca en /precios/catalogo. Autocontenido
// (sin cmdk/popover), como ProductoPicker. Handoff selector-de-linea-sin-buscador.
function CatalogoCombobox({
  id, catalogoInicial, selected, tipoPrecioId, tenant, disabled, localSearch, onPick,
}: {
  id?: string;
  catalogoInicial: Producto[];
  selected: Producto | null;
  tipoPrecioId?: string | null;
  tenant?: string | null;
  disabled?: boolean;
  // Una factura de CONSULTA ya trae su catálogo completo (contexto=consulta, pocos conceptos) en
  // `catalogoInicial`: buscar ahí mismo en vez de pegarle a /prices/catalog, que no filtra por
  // contexto y puede devolver el catálogo entero de ventas (handoff-factura-consulta-libre).
  localSearch?: boolean;
  onPick: (p: Producto) => void;
}) {
  const t = useTranslations("facturacion");
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(id);
  }, [query]);
  React.useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  // The list must fit INSIDE the card holding this form (cards clip their overflow) and the viewport:
  // it opens downward when there is room, otherwise upward, capped to the space it actually has.
  const [placement, setPlacement] = React.useState<{ up: boolean; maxHeight: number }>({ up: false, maxHeight: 288 });
  React.useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const el = rootRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const box = el.closest('[data-slot="card"]')?.getBoundingClientRect();
      const gap = 8;
      const below = Math.min(box?.bottom ?? window.innerHeight, window.innerHeight) - r.bottom - gap;
      const above = r.top - Math.max(box?.top ?? 0, 0) - gap;
      const up = below < 160 && above > below;
      const maxHeight = Math.round(Math.max(96, Math.min(288, up ? above : below)));
      // Scrolling the list itself also fires "scroll": skip the re-render when nothing moved.
      setPlacement((prev) => (prev.up === up && prev.maxHeight === maxHeight ? prev : { up, maxHeight }));
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const q = debounced.trim();
  const qLower = q.toLowerCase();
  const localResultados = React.useMemo(
    () =>
      catalogoInicial.filter(
        (p) => p.name.toLowerCase().includes(qLower) || (p.sku ?? "").toLowerCase().includes(qLower),
      ),
    [catalogoInicial, qLower],
  );
  // Buscar por SKU y por nombre en el catálogo de precios (alcanza TODO, no solo los 100). El precio
  // definitivo lo resuelve AddItem; aquí solo se necesita id/sku/nombre para elegir.
  const searchRes = useResource<Producto[]>(
    () =>
      !localSearch && q.length >= 1
        ? listCatalogoPrecios(tipoPrecioId ? { q, priceTypeId: tipoPrecioId, limit: 50 } : { q, limit: 50 }, tenant ?? undefined)
            .then((r) => r.items.map((row) => ({ id: row.productId, name: row.name, sku: row.sku, price: row.price } as unknown as Producto)))
        : Promise.resolve([]),
    [q, tipoPrecioId, tenant, localSearch],
  );
  const buscando = !localSearch && q.length >= 1 && searchRes.state.kind === "loading";
  const resultados = q.length < 1 ? catalogoInicial : localSearch ? localResultados : searchRes.state.kind === "ok" ? searchRes.state.data : [];

  const etiqueta = selected ? (selected.sku ? `${selected.sku} — ${selected.name}` : selected.name) : "";

  return (
    <div ref={rootRef} className="relative">
      <SearchInput
        id={id}
        value={open ? query : etiqueta}
        onChange={(e) => { setQuery(e.target.value); if (!open) setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={t("selectProduct")}
        disabled={disabled}
        className="h-9 w-full"
      />
      {open && (
        <div
          className={"absolute left-0 z-50 w-max min-w-full max-w-[min(40rem,85vw)] overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md " + (placement.up ? "bottom-full mb-1" : "top-full mt-1")}
          style={{ maxHeight: placement.maxHeight }}
        >
          {buscando && <ProductOptionsSkeleton />}
          {!buscando && resultados.length === 0 && (
            <p className="px-2 py-2 text-xs text-muted-foreground">{q ? t("noMatches") : t("selectProduct")}</p>
          )}
          {!buscando && resultados.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { onPick(p); setOpen(false); setQuery(""); setDebounced(""); }}
              title={p.sku ? `${p.sku} — ${p.name}` : p.name}
              className="grid w-full grid-cols-[minmax(5rem,9rem)_1fr] items-baseline gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
            >
              <span className="truncate font-mono text-xs text-muted-foreground">{p.sku}</span>
              <span className="min-w-0 truncate">{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AddItem({ catalogo, showIvu, tipoPrecioId, tenant, disabled, isConsulta, onAdd }: { catalogo: Producto[]; showIvu?: boolean; tipoPrecioId?: string | null; tenant?: string | null; disabled?: boolean; isConsulta?: boolean; onAdd: (p: { productId: string; description: string; quantity: number; sessions?: number; unitPrice?: number; taxable?: boolean; meta?: Record<string, number | string> }) => Promise<boolean> }) {
  const t = useTranslations("facturacion");
  const tRoot = useTranslations();
  const [prodId, setProdId] = React.useState("");
  const [cant, setCant] = React.useState("1");
  const [precio, setPrecio] = React.useState(""); // override manual (vacío = precio de la lista de la factura)
  const [gravadoOverride, setGravadoOverride] = React.useState<boolean | null>(null); // null = default del producto
  const [metaVals, setMetaVals] = React.useState<Record<string, string>>({}); // valores de columnas multiplicador/informativo
  // Productos elegidos por BÚSQUEDA que no están en la carga inicial de 100 (p. ej. CMALA01): se recuerdan
  // aquí para que toda la lógica (precio, columnas, línea) los resuelva igual. Handoff selector-de-linea-sin-buscador.
  const [extra, setExtra] = React.useState<Producto[]>([]);
  const resolve = (pid: string) => extra.find((p) => p.id === pid) ?? catalogo.find((p) => p.id === pid);
  const prod = resolve(prodId);

  // IVU (§2): el default nace del producto (gravado), NO fijo en ON. El cajero puede sobreescribir.
  const gravadoEff = gravadoOverride ?? !!(prod as { taxable?: boolean } | undefined)?.taxable;

  // Columnas dinámicas por producto: días/áreas/sesiones/dosis. multiplicador→total, informativo→muestra.
  const colsRes = useResource<ColumnaFacturacion[]>(
    () => (prodId ? listColumnasFacturacion(prodId, tenant ?? undefined) : Promise.resolve([])),
    [prodId, tenant],
  );
  const capturables = (colsRes.state.kind === "ok" ? colsRes.state.data : []).filter(
    (c) => c.role === "multiplicador" || c.role === "informativo",
  );
  // Opciones INLINE de un select de captura (nuevo: `render.opciones` en la propia columna; antes los
  // select sacaban sus opciones de un catálogo). Sirve para cualquier select así declarado (p. ej. la ZONA
  // del Protocolo Articular: rodilla|codo|cadera|hombro). Contrato: HANDOFF-zona-protocolo-articular.
  const opcionesDe = (c: ColumnaFacturacion): { value: string; labelKey?: string }[] => {
    const r = c.render as { opciones?: { value: string; labelKey?: string }[] } | null;
    return Array.isArray(r?.opciones) ? r!.opciones : [];
  };
  const esSelectCaptura = (c: ColumnaFacturacion) => c.type === "select" && opcionesDe(c).length > 0;

  // Autocálculo Dosis→Cantidad (potes/frascos): al cambiar la Dosis, Cantidad = ceil(dosis×días/unidadesPorEnvase).
  // unidadesPorEnvase (de NTPRODUCTOS.CapsulasXUni) y diasTratamiento vienen del catálogo (BE, en prod);
  // si faltan → cantidad manual, sin autocálculo.
  const capsUnit = prod?.unitsPerContainer ?? null;
  const diasTrat = prod?.treatmentDays ?? 30; // fallback si el producto no tiene el dato
  const dosisClave = capturables.find((c) => /dosis/i.test(c.slug))?.slug ?? null;
  const sugeridoClave = capturables.find((c) => /sugerid/i.test(c.slug))?.slug ?? null;

  // Package lines (laser, PEMF…): the group has a multiplier column that COUNTS VISITS. There the units
  // are areas × days and Cantidad is read-only; what is sent is the number of PACKAGES (usually 1). The
  // desk used to type the expected total into Cantidad as well and the BE (quantity × areas × days ×
  // price) multiplied it again — 2 × 6 × 12 (owner, 05-nov-2026). Data-driven, never product names.
  const multipliers = capturables.filter((c) => c.role === "multiplicador" && !esSelectCaptura(c));
  const packageMode = isPackageLine(multipliers);
  const [paquetes, setPaquetes] = React.useState("1");

  // Sesiones por unidad (cmr-be #657): sin tocar nada, GLP-1 nace con cantidad × sessionsPerUnit (el
  // BE lo calcula si no se manda `sessions`). Mostrado editable; solo se manda si el cajero lo cambió.
  const sessionsPerUnit = (prod as { sessionsPerUnit?: number | null } | undefined)?.sessionsPerUnit ?? null;
  const cantNum = Math.max(1, Math.floor(Number(cant) || 1));
  const sesionesDefault = defaultSessionsForLine(cantNum, sessionsPerUnit);
  const [sesionesOverride, setSesionesOverride] = React.useState("");
  const sesionesShown = sesionesOverride !== "" ? sesionesOverride : sesionesDefault != null ? String(sesionesDefault) : "";

  // Defaults por columna (modelo del dueño): áreas = 1; días = cantidad (mismas visitas); resto vacío.
  // El valor mostrado = override del usuario (metaVals) ?? default → sin efectos ni setState en render.
  const isArea = (c: string) => /[aá]rea/i.test(c);
  const isDias = (c: string) => /d[ií]a/i.test(c) && !/dosis/i.test(c);
  // áreas = preset del producto (areasDefault ?? 1); días = cantidad (mismas visitas). Data-driven (PR #158).
  const areasDefault = (prod as { defaultAreas?: number | null } | undefined)?.defaultAreas ?? 1;
  // In package mode days start at the product's treatment days (TD12 → 12), never at a typed quantity.
  const diasPaquete = prod?.treatmentDays != null ? String(prod.treatmentDays) : "";
  const defMeta = (c: string) => (isArea(c) ? String(areasDefault) : isDias(c) ? (packageMode ? diasPaquete : cant) : "");
  const metaShown = (c: string) => metaVals[c] ?? defMeta(c);
  const unidades = packageMode ? packageUnits(multipliers, metaShown) : 0;

  // Aviso amarillo, sin bloquear (handoff aviso-sesiones-distintas-a-cantidad, owner 04-dic-2026):
  // las sesiones REALES de la línea pueden venir del campo de arriba (productos con sessionsPerUnit,
  // p. ej. GLP-1) o de una columna informativa data-driven llamada «sesiones» (Vitamina C, Láser
  // intravenoso — el caso real que lo motivó, invoice 245957). Las líneas con multiplicadores (láser
  // áreas×días) ya calculan sus propias sesiones y nunca se comparan.
  const sesionesCol = capturables.find((c) => c.slug === "sesiones" && c.role === "informativo");
  const sesionesIngresadasRaw = sesionesCol ? metaShown(sesionesCol.slug) : sessionsPerUnit != null ? sesionesShown : "";
  const sesionesIngresadas = sesionesIngresadasRaw.trim() === "" ? null : Number(sesionesIngresadasRaw);
  const mismatch = prod
    ? sessionsMismatch({ quantity: cantNum, sessions: sesionesIngresadas, sessionsPerUnit, hasMultipliers: packageMode })
    : null;

  // Flujo con Enter: cantidad → columnas (áreas, días…) → Enter en la última confirma la línea. La
  // navegación se resuelve por DOM DENTRO del handler (marca `data-flow`), sin refs leídos en render.
  const selectOnFocus = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();
  const onFlowKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat) return; // a held Enter must not add the same line twice
    const cont = e.currentTarget.closest("[data-addline]");
    const inputs = cont ? Array.from(cont.querySelectorAll<HTMLInputElement>("[data-flow]")) : [];
    const next = inputs[inputs.indexOf(e.currentTarget) + 1];
    if (next) {
      next.focus();
      next.select();
    } else if (!addDisabled) {
      // Same rule as the button: nothing missing, the price resolved, the page not busy.
      void add();
    }
  };

  function onMetaChange(clave: string, value: string) {
    const dosis = Number(value);
    const sugerida =
      clave === dosisClave && capsUnit && capsUnit > 0 && diasTrat > 0 && dosis > 0
        ? Math.ceil((dosis * diasTrat) / capsUnit)
        : null;
    setMetaVals((m) => {
      const next = { ...m, [clave]: value };
      if (sugerida != null && sugeridoClave) next[sugeridoClave] = String(sugerida);
      return next;
    });
    if (sugerida != null) setCant(String(sugerida)); // pre-llena Cantidad, queda editable
  }

  // PREVIEW DEL PRECIO: /invoices/catalog YA trae `price` resuelto por el centro de la factura (no
  // está en el tipo generado ProductoEntity, pero el BE lo manda) — usarlo directo evita un segundo
  // round-trip a /prices/catalog, que exige `prices.read` aparte y en una consulta no filtra por
  // contexto (handoff-factura-consulta-libre). Solo se pega a /prices/catalog cuando el producto NO
  // trae el precio ya puesto (p. ej. uno encontrado por búsqueda server-side en ventas generales).
  const precioEmbebido = (resolve(prodId) as { price?: number | null } | undefined)?.price;
  const precioRes = useResource<number | null>(
    () => {
      if (precioEmbebido != null) return Promise.resolve(precioEmbebido);
      const p = resolve(prodId);
      if (!p) return Promise.resolve(null);
      const q = p.sku ?? p.name;
      const opts = tipoPrecioId ? { priceTypeId: tipoPrecioId, q, limit: 50 } : { q, limit: 50 };
      return listCatalogoPrecios(opts, tenant ?? undefined).then(async (res) => {
        let row = res.items.find((r) => r.productId === p.id) ?? null;
        if (!row || row.price == null) {
          const eff = await listCatalogoPrecios({ q, limit: 50 }, tenant ?? undefined);
          row = eff.items.find((r) => r.productId === p.id) ?? row;
        }
        return row?.price ?? null;
      });
    },
    [prodId, tipoPrecioId, tenant, precioEmbebido],
  );
  const buscando = precioRes.state.kind === "loading" && !!prodId;
  const precioLista = precioRes.state.kind === "ok" ? precioRes.state.data : null;
  const precioMostrado = precio !== "" ? precio : precioLista != null ? String(precioLista) : "";
  // Required and EMPTY (product, zone…) block adding the line and are listed under the row. While the
  // price is still being looked up the line waits too (sending it without a price would fall back to the
  // base price). `disabled` = the page is busy saving. One value drives the button and Enter.
  const missing = addLineMissing({
    productId: prod ? prodId : "",
    columns: capturables.map((c) => ({ slug: c.slug, required: c.required, value: metaShown(c.slug) })),
  }).map((f) => {
    if (f === "product") return t("lineProduct");
    const col = capturables.find((c) => `column.${c.slug}` === f);
    return col ? tRoot(col.labelKey) : f;
  });
  const lineState = { missing, reason: buscando ? t("priceLoading") : null, blocked: buscando, submitting: !!disabled };
  const { disabled: addDisabled, hint } = footerState(lineState);
  const hintId = React.useId() + "-hint";

  function pick(p: Producto) {
    // Recordar el producto si vino de la búsqueda (no está en los 100 iniciales) → resolve() lo encuentra.
    setExtra((prev) =>
      prev.some((x) => x.id === p.id) || catalogo.some((x) => x.id === p.id) ? prev : [...prev, p],
    );
    setProdId(p.id);
    setGravadoOverride(null); // vuelve al default del nuevo producto
    setMetaVals({});
    setPrecio("");
    setPaquetes("1");
    setSesionesOverride("");
    // Cantidad = diasTratamiento del pack (TD12→12…). Si el producto no lo trae → campo VACÍO (no 1).
    const dt = (p as { treatmentDays?: number | null }).treatmentDays;
    setCant(dt != null ? String(dt) : "");
  }

  async function add() {
    if (!prod) return; // narrowing only: `missing` lists the product while it does not resolve
    // Solo mandamos `gravado` cuando lo SABEMOS (el producto lo trae) o el cajero lo tocó; si un producto
    // de búsqueda no trae el dato, se OMITE y el BE aplica el default del producto (no forzar «exento»).
    const prodGravado = (prod as { taxable?: boolean | null }).taxable;
    const gravadoKnown = prodGravado != null || gravadoOverride != null;
    const g = gravadoOverride ?? !!prodGravado;
    // Enviar SIEMPRE el precioUnitario resuelto (override del cajero ?? precio del catálogo por-sesión).
    // Si no se envía, el compuesto cae al precio-base (TD12=70) en vez del combo (50) → BE PR láser/precio.
    const precioOverride = precio.trim() === "" ? undefined : Math.max(0, Number(precio) || 0);
    const precioUnitarioEff = precioOverride ?? (precioLista != null ? precioLista : undefined);
    // meta = valores de las columnas de captura (por su clave). Número para multiplicador/informativo
    // (áreas, días…, el server calcula el total) y STRING para los select (p. ej. zona=rodilla).
    const meta: Record<string, number | string> = {};
    capturables.forEach((c) => {
      const raw = metaShown(c.slug); // override del usuario o el default (áreas=1, días=cantidad)
      if (raw == null || raw.trim() === "") return;
      if (esSelectCaptura(c)) { meta[c.slug] = raw; return; } // valor de opción (string)
      if (!Number.isNaN(Number(raw))) meta[c.slug] = Number(raw);
    });
    // sessions: con la columna informativa «sesiones» (Vitamina C, Láser intravenoso…) SIEMPRE se
    // manda lo escrito — no hay default que comparar (handoff aviso-sesiones-distintas-a-cantidad: el
    // aviso compara justo esto contra cantidad × sessionsPerUnit, así que lo que se avisa y lo que se
    // guarda tienen que ser el mismo número). Con el campo de sessionsPerUnit (GLP-1…) solo se manda
    // si el cajero lo tocó — sin tocar nada, el BE calcula cantidad × sessionsPerUnit solo (cmr-be
    // #657, handoff-sesiones-por-unidad).
    const sesionesNum = sesionesCol ? (sesionesIngresadas ?? undefined) : sessionsToSend(sesionesOverride);
    // Cleared only when the line was added: on failure what was typed stays, to retry without retyping.
    const added = await onAdd({
      productId: prod.id,
      description: prod.name,
      quantity: Math.max(1, Math.floor(Number(packageMode ? paquetes : cant) || 1)),
      ...(sesionesNum !== undefined ? { sessions: sesionesNum } : {}),
      ...(precioUnitarioEff !== undefined ? { unitPrice: precioUnitarioEff } : {}),
      // Solo el flag gravado (cuando se conoce): NO se manda impuestoId — el servidor resuelve el impuesto
      // por la cascada del precio (desglose Estatal+Municipal completo). Handoff IVU compuesto.
      ...(gravadoKnown ? { taxable: g } : {}),
      ...(Object.keys(meta).length ? { meta } : {}),
    });
    if (!added) return;
    setProdId(""); setCant("1"); setPrecio(""); setGravadoOverride(null); setMetaVals({}); setPaquetes("1"); setSesionesOverride("");
  }

  return (
    <div data-addline className="grid grid-cols-2 items-end gap-3 md:flex md:flex-wrap">
      <Field label={t("addItem")} htmlFor="add-line-product" required className="col-span-2 min-w-48 flex-1 space-y-1">
        <CatalogoCombobox
          id="add-line-product"
          catalogoInicial={catalogo}
          selected={prod ?? null}
          tipoPrecioId={tipoPrecioId}
          tenant={tenant}
          disabled={disabled}
          localSearch={isConsulta}
          onPick={pick}
        />
      </Field>
      {/* Columnas dinámicas del producto (áreas/días/sesiones/dosis) + selects declarados (p. ej. ZONA).
          Van ANTES de Cantidad: primero áreas y días (así se lee «áreas × días»), Cantidad después. El
          Enter fluye producto → áreas → días → Cantidad → Agregar. Handoff descuento-… (posición). */}
      {capturables.map((c) => {
        const requeridoVacio = c.required && String(metaShown(c.slug)).trim() === "";
        if (esSelectCaptura(c)) {
          return (
            <Field key={c.slug} label={tRoot(c.labelKey)} htmlFor={`add-line-${c.slug}`} required={!!c.required} className="w-32 space-y-1">
              <Select value={metaShown(c.slug) || undefined} onValueChange={(v) => setMetaVals((m) => ({ ...m, [c.slug]: v }))}>
                <SelectTrigger id={`add-line-${c.slug}`} className={"h-9 w-full " + (requeridoVacio ? "border-destructive" : "")}>
                  <SelectValue placeholder={t("selectPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {opcionesDe(c).map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.labelKey && tRoot.has(o.labelKey) ? tRoot(o.labelKey) : o.value}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          );
        }
        return (
          <Field key={c.slug} label={tRoot(c.labelKey)} htmlFor={`add-line-${c.slug}`} required={!!c.required} className="w-24 space-y-1">
            <Input
              id={`add-line-${c.slug}`}
              data-flow={c.slug === sugeridoClave ? undefined : true}
              value={metaShown(c.slug)}
              onChange={(e) => onMetaChange(c.slug, e.target.value)}
              onFocus={selectOnFocus}
              onKeyDown={onFlowKey}
              readOnly={c.slug === sugeridoClave}
              className={"h-9 text-right tabular-nums " + (c.role === "informativo" ? "opacity-80 " : "") + (c.slug === sugeridoClave ? "bg-muted" : "")}
              inputMode="decimal"
              placeholder={c.role === "multiplicador" ? "×" : ""}
            />
          </Field>
        );
      })}
      {/* Package lines: Units (areas × days) shown LOCKED, and the packages as their own explicit field. */}
      {packageMode ? (
        <>
          <Field label={t("unitsAreasDays")} htmlFor="add-line-units" className="w-32 space-y-1">
            <Input id="add-line-units" value={unidades ? String(unidades) : ""} readOnly tabIndex={-1} className="h-9 bg-muted text-right font-semibold tabular-nums" title={t("unitsAreasDaysHint")} />
          </Field>
          <Field label={t("packages")} htmlFor="add-line-packages" className="w-20 space-y-1">
            <Input id="add-line-packages" data-flow value={paquetes} onChange={(e) => setPaquetes(e.target.value)} onFocus={selectOnFocus} onKeyDown={onFlowKey} className="h-9 text-right tabular-nums" inputMode="numeric" title={t("packagesHint")} />
          </Field>
        </>
      ) : (
      /* Cantidad DESPUÉS de áreas/días. Con dosis, ya viene pre-calculada; queda editable. */
      <Field label={t("qty")} htmlFor="add-line-qty" className="w-20 space-y-1">
        <Input
          id="add-line-qty"
          data-flow
          value={cant}
          onChange={(e) => setCant(e.target.value)}
          onFocus={selectOnFocus}
          onKeyDown={onFlowKey}
          className="h-9 text-right tabular-nums"
          inputMode="numeric"
        />
      </Field>
      )}
      {sessionsPerUnit != null && !packageMode && (
        <Field label={t("sessionsFormula", { qty: cantNum, perUnit: sessionsPerUnit })} htmlFor="add-line-sessions" className="w-28 space-y-1">
          <Input
            id="add-line-sessions"
            data-flow
            value={sesionesShown}
            onChange={(e) => setSesionesOverride(e.target.value)}
            onFocus={selectOnFocus}
            onKeyDown={onFlowKey}
            className="h-9 text-right tabular-nums"
            inputMode="numeric"
          />
        </Field>
      )}
      <Field label={t("price")} htmlFor="add-line-price" className="w-28 space-y-1">
        <Input id="add-line-price" value={precioMostrado} onChange={(e) => setPrecio(e.target.value)} placeholder={buscando ? "…" : t("priceAuto")} title={t("priceAutoHint")} className="h-9 text-right tabular-nums" inputMode="decimal" />
      </Field>
      {showIvu && (
        <Field label={t("ivu")} htmlFor="add-line-ivu" className="space-y-1">
          <button
            id="add-line-ivu"
            type="button"
            onClick={() => setGravadoOverride(!gravadoEff)}
            className={"h-9 rounded-md border px-3 text-[11px] font-medium " + (gravadoEff ? "bg-info/15 text-info-foreground" : "text-muted-foreground")}
            title={t("ivuToggleHint")}
          >
            {gravadoEff ? t("ivuGravado") : t("ivuExento")}
          </button>
        </Field>
      )}
      <Button
        type="button"
        size="sm"
        className="col-span-2 h-9 md:col-span-1"
        disabled={addDisabled}
        aria-describedby={hint ? hintId : undefined}
        onClick={() => void add()}
      >
        {t("add")}
      </Button>
      {hint && (
        <div className="col-span-2 md:basis-full">
          <MissingHint id={hintId} missing={lineState.missing} reason={lineState.reason} blocked={lineState.blocked} />
        </div>
      )}
      {/* No bloquea: solo obliga a leer (nada de toast que desaparece solo). Owner, 04-dic-2026. */}
      {mismatch && (
        <div className="col-span-2 md:basis-full">
          <Alert variant="warning">
            <HugeiconsIcon icon={Alert02Icon} />
            <AlertDescription>
              {t("sessionsMismatchWarning", { qty: cantNum, sessions: mismatch.actual })}
            </AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}
