"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { canRefundInvoice, isIssuedInvoice, refundCapOf, refundableOf, unallocatedRefundOf } from "@/lib/factura/refund-status";
import { toast } from "sonner";
import {
  allToOne,
  displayedLines,
  mismatchOf,
  paidMethodsFirst,
  reimbursementPayload,
  splitAsPaid,
  splitGap,
  type SplitLine,
} from "@/lib/facturacion/refund-split";
import { RefundReimbursementsEditor } from "@/components/facturacion/refund-reimbursements-editor";

import {
  getFactura,
  getFormasPago,
  getPrecioBase,
  getPoliticaDevolucion,
  devolverFactura,
  type FacturaConItems,
  type FacturaItem,
  type FormaPago,
  type DevolverPayload,
} from "@/lib/api/facturas";
import { useResource } from "@/hooks/use-resource";
import { compDefaultRefund, compKeyOf, type RefundableComp } from "@/lib/factura/component-refund";
import { legacyRefundCheck, toleranceFrom } from "@/lib/factura/legacy-refund-rounding";
import { toastError, isRateLimited } from "@/lib/api/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ShellCrumb } from "@/components/shell-crumb";
import { Bar } from "@/components/facturacion/invoice-detail-skeleton";
import { ReturnFormSkeleton, ReturnSummarySkeleton } from "@/components/facturacion/invoice-return-skeleton";

const n = (v: unknown) => Number(v ?? 0);
const money = (v: unknown) => `$${n(v).toFixed(2)}`;

// Ahead of the generated schema (cmr-be #705): DevolverComponenteDto still types
// `invoiceItemComponentId` as the only, required id. A component with no id sends `productId`
// instead; the BE accepts either (handoff .personal/handoff-devolucion-espejo-de-la-factura.md).
type DevolverPayloadConProducto = Omit<DevolverPayload, "items"> & {
  items: (Omit<DevolverPayload["items"][number], "componentes"> & {
    componentes?: (
      | { invoiceItemComponentId: string; quantity?: number; refundedPrice?: number }
      | { productId: string; quantity?: number; refundedPrice?: number }
    )[];
  })[];
};

type CompRow = RefundableComp & { name?: string };

// Helpers PUROS (módulo) para poder pre-llenar en los initializers de useState.
// a_la_entrega se devuelve por SESIONES no entregadas; el resto por cantidad. Si a_la_entrega no trae
// sesiones (>0), cae a cantidad para no mostrar la línea "en cero".
const esEntrega = (it: FacturaItem) => String(it.deductionMode) === "a_la_entrega" && n(it.sessions) > 0;
// What a line can still return: the BE's derived refundableQuantity / refundableSessions (cmr-be #650,
// already net of delivered, returned and transferred), via lib/factura/refund-status.ts.
const dispCant = (it: FacturaItem) => refundableOf(it as Parameters<typeof refundableOf>[0], "quantity");
const dispSes = (it: FacturaItem) => refundableOf(it as Parameters<typeof refundableOf>[0], "sessions");
const dispDe = (it: FacturaItem) => (esEntrega(it) ? dispSes(it) : dispCant(it));
const billedQty = (it: FacturaItem) => (esEntrega(it) ? n(it.sessions) : n(it.quantity)) || 0;
const lineBilledTotal = (it: FacturaItem) => n(it.total) || n(it.quantity) * n(it.unitPrice);
// Reembolso EXACTO facturado por unidad × devuelto (incluye descuento/impuesto tal como se facturó).
const exactRefund = (it: FacturaItem, q: number) => {
  const bq = billedQty(it);
  return bq > 0 ? (q / bq) * lineBilledTotal(it) : 0;
};
const compsDe = (it: FacturaItem): CompRow[] => (it as { content?: CompRow[] }).content ?? [];
const ck = (itemId: string, compKey: string) => `${itemId}::${compKey}`;

// Devolución a PANTALLA COMPLETA (tipo factura). La lógica/estado vive en <DevolverForm>, remontado por
// key={factura.id} → sus initializers PRE-LLENAN "como facturada" con la factura exacta (cantidades
// completas + reembolso = total facturado). Editable hacia abajo para parciales.
export default function DevolverFacturaPage() {
  const params = useParams<{ id: string }>();
  const id = String(params.id);
  const centro = useSearchParams().get("centro") ?? undefined;
  const t = useTranslations("facturacionList.actions");
  const tf = useTranslations("facturacion");
  const tRoot = useTranslations();

  const { state: facturaState, reload: recargarFactura } = useResource<FacturaConItems>(() => getFactura(id, centro), [id, centro]);
  const formasRes = useResource<FormaPago[]>(() => getFormasPago(centro), [centro]);
  const factura = facturaState.kind === "ok" ? facturaState.data : null;
  const items = factura?.items ?? [];
  const formas = (formasRes.state.kind === "ok" ? formasRes.state.data : []).filter((f) => f.active !== false);

  const backHref = `/billing/invoices/${id}${centro ? `?centro=${centro}` : ""}`;
  const pac = factura?.patient;
  const pacNombre = pac ? (pac.displayName || [pac.firstName, pac.lastName].filter(Boolean).join(" ")) : "";
  const loading = facturaState.kind === "loading";

  return (
    <PageContainer>
      {/* Top bar: Facturación general › Factura S… › Devolver (no in-page back link). */}
      <ShellCrumb
        label={t("returnTitle")}
        parents={[
          {
            label: [
              tRoot("receipt.invoice"),
              factura?.number != null ? `${factura.series ? `${factura.series}-` : "F"}${factura.number}` : null,
            ]
              .filter(Boolean)
              .join(" "),
            href: backHref,
          },
        ]}
      />

      <PageHeader
        title={
          loading ? <span className="flex h-8 items-center"><Bar className="h-6 w-56" /></span> : pacNombre || t("returnTitle")
        }
        count={
          loading ? <Bar className="h-7 w-20" /> : factura?.number != null && (
            <span className="rounded-md bg-background/70 px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ring-1 ring-border">
              {factura.series ? `${factura.series}-` : "F"}{String(factura.number)}
            </span>
          )
        }
      />
      {/* Resumen de la factura (referencia): subtotal, descuento (%/$), impuesto (detalle al click), total */}
      {loading && <ReturnSummarySkeleton />}
      {factura && (
        <div className="rounded-xl border bg-card px-5 py-4 shadow-xs">
          <ResumenFactura factura={factura} />
        </div>
      )}

      {loading ? (
        <ReturnFormSkeleton />
      ) : facturaState.kind === "fail" ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-destructive">
            {isRateLimited(facturaState.message) ? tRoot("common.rateLimited") : facturaState.message}
          </p>
          <Button variant="outline" size="sm" onClick={recargarFactura}>{tRoot("common.retry")}</Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tf("noItems")}</p>
      ) : !canRefundInvoice(factura ?? {}) ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            {isIssuedInvoice(factura?.status) ? t("returnAlreadyFull") : t("returnOnlyIssued")}
          </p>
          <Button variant="outline" size="sm" asChild><Link href={backHref}>{tf("back")}</Link></Button>
        </div>
      ) : (
        <DevolverForm key={factura!.id} factura={factura!} formas={formas} id={id} centro={centro} backHref={backHref} />
      )}
    </PageContainer>
  );
}

// Resumen de la factura en la cabecera (referencia clara de lo que se está devolviendo).
function ResumenFactura({ factura }: { factura: FacturaConItems }) {
  const tf = useTranslations("facturacion");
  const [verImp, setVerImp] = React.useState(false);
  const f = factura as unknown as {
    subtotal?: number; discount?: number; globalDiscountType?: string; globalDiscountValue?: number;
    tax?: number; total?: number; taxes?: { name?: string; rate?: number; amount?: number }[];
  };
  const desc = n(f.discount);
  const descTxt =
    f.globalDiscountType === "porcentaje" && n(f.globalDiscountValue) > 0
      ? `${n(f.globalDiscountValue)}% · ${money(desc)}`
      : money(desc);
  // Desglose del IVU (Estatal + Municipal) TAL CUAL del BE; sin filtrar por monto>0 (un 0,00 gravado va).
  const imps = f.taxes ?? [];

  return (
    <div className="mt-3 border-t pt-3">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-2">
        <div className="flex flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{tf("subtotal")}</span>
          <span className="text-sm text-muted-foreground tabular-nums">{money(f.subtotal)}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{tf("discount")}</span>
          <span className="text-sm text-muted-foreground tabular-nums">{desc > 0 ? `- ${descTxt}` : money(0)}</span>
        </div>
        <div className="flex flex-col">
          <button type="button" onClick={() => setVerImp((v) => !v)} className="text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground">
            {tf("tax")} {imps.length > 0 ? (verImp ? "▾" : "▸") : ""}
          </button>
          <span className="text-sm font-medium tabular-nums">{money(f.tax)}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-primary/80">{tf("total")}</span>
          <span className="text-base font-bold tabular-nums">{money(f.total)}</span>
        </div>
      </div>
      {verImp && imps.length > 0 && (
        <div className="mt-2 space-y-0.5">
          {imps.map((im, i) => (
            <div key={i} className="flex justify-between gap-4 text-xs text-muted-foreground">
              <span>{(im.name || tf("tax")) + (im.rate != null ? ` (${im.rate}%)` : "")}</span>
              <span className="tabular-nums">{money(im.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DevolverForm({
  factura,
  formas,
  id,
  centro,
  backHref,
}: {
  factura: FacturaConItems;
  formas: FormaPago[];
  id: string;
  centro?: string;
  backHref: string;
}) {
  const t = useTranslations("facturacionList.actions");
  const tf = useTranslations("facturacion");
  const router = useRouter();
  const tRoot = useTranslations();
  const items = React.useMemo<FacturaItem[]>(() => factura.items ?? [], [factura]);

  // PRE-LLENADO "como facturada" (default): cantidades COMPLETAS + reembolso EXACTO = total facturado.
  // Se hace en los initializers (una vez al montar, keyed por factura.id) → sin effects.
  const [politica, setPolitica] = React.useState<"como_facturada" | "precio_base">("como_facturada");
  const [cant, setCant] = React.useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    items.forEach((it) => { if (!esEntrega(it)) { const d = dispCant(it); if (d > 0) m[it.id] = String(d); } });
    return m;
  });
  const [ses, setSes] = React.useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    items.forEach((it) => { if (esEntrega(it)) { const d = dispSes(it); if (d > 0) m[it.id] = String(d); } });
    return m;
  });
  const [precio, setPrecio] = React.useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    items.forEach((it) => { const d = dispDe(it); if (d > 0) m[it.id] = exactRefund(it, d).toFixed(2); });
    return m;
  });
  const [bases, setBases] = React.useState<Record<string, number>>({});
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const [compCant, setCompCant] = React.useState<Record<string, string>>({});
  const [compPrecio, setCompPrecio] = React.useState<Record<string, string>>({});
  const [motivo, setMotivo] = React.useState("");
  // How the money goes back: one line (the whole net, the old single method) or a split (cmr-be #789).
  const [lines, setLines] = React.useState<SplitLine[]>([{ paymentMethodId: "", amount: "" }]);
  const methods = React.useMemo(() => paidMethodsFirst(formas, factura.payments ?? []), [formas, factura]);
  const [busy, setBusy] = React.useState(false);

  const defaultRefund = (it: FacturaItem) => exactRefund(it, esEntrega(it) ? Number(ses[it.id] || 0) : Number(cant[it.id] || 0));
  const refundDe = (it: FacturaItem) => (precio[it.id]?.trim() ? Number(precio[it.id]) : defaultRefund(it));

  // Al cambiar cantidad en "como facturada", auto-rellena el reembolso EXACTO (editable). precio_base no toca.
  // Se topa al DISPONIBLE (no se puede devolver más de lo que queda): el atributo max no bloquea el tecleo.
  function onQtyChange(it: FacturaItem, val: string) {
    const disp = dispDe(it);
    const q0 = Number(val || 0);
    const val2 = val.trim() !== "" && q0 > disp ? String(disp) : val;
    (esEntrega(it) ? setSes : setCant)((m) => ({ ...m, [it.id]: val2 }));
    if (politica === "como_facturada") {
      const q = Number(val2 || 0);
      setPrecio((m) => ({ ...m, [it.id]: q > 0 ? exactRefund(it, q).toFixed(2) : "" }));
    }
  }
  function onCompQtyChange(it: FacturaItem, c: CompRow, val: string) {
    const key = ck(it.id, compKeyOf(c));
    setCompCant((m) => ({ ...m, [key]: val }));
    if (politica === "como_facturada") {
      const q = Number(val || 0);
      setCompPrecio((m) => ({ ...m, [key]: q > 0 ? compDefaultRefund(c, q).toFixed(2) : "" }));
    }
  }
  function cambiarPolitica(v: "como_facturada" | "precio_base") {
    setPolitica(v);
    if (v === "como_facturada") {
      setPrecio(() => {
        const next: Record<string, string> = {};
        items.forEach((it) => {
          const q = esEntrega(it) ? Number(ses[it.id] || 0) : Number(cant[it.id] || 0);
          if (q > 0) next[it.id] = exactRefund(it, q).toFixed(2);
        });
        return next;
      });
      setCompPrecio(() => {
        const next: Record<string, string> = {};
        items.forEach((it) => compsDe(it).forEach((c) => {
          const key = ck(it.id, compKeyOf(c));
          const q = Number(compCant[key] || 0);
          if (q > 0) next[key] = compDefaultRefund(c, q).toFixed(2);
        }));
        return next;
      });
    } else {
      setPrecio({});
      setCompPrecio({});
    }
  }

  const compSelDe = (it: FacturaItem) => compsDe(it).filter((c) => Number(compCant[ck(it.id, compKeyOf(c))] || 0) > 0);
  const compRefund = (it: FacturaItem, c: CompRow) => {
    const key = ck(it.id, compKeyOf(c));
    if (compPrecio[key]?.trim()) return Number(compPrecio[key]);
    return compDefaultRefund(c, Number(compCant[key] || 0));
  };
  const lineSel = (it: FacturaItem) => (esEntrega(it) ? Number(ses[it.id] || 0) > 0 : Number(cant[it.id] || 0) > 0);
  const seleccion = items.filter((it) => lineSel(it) || compSelDe(it).length > 0);
  const neto = seleccion.reduce((s, it) => {
    let x = lineSel(it) ? refundDe(it) : 0;
    compSelDe(it).forEach((c) => (x += compRefund(it, c)));
    return s + x;
  }, 0);
  // A legacy invoice's own rounding (a cent or two) does not block: the BE trims it (cmr-be #643).
  const policy = useResource(() => getPoliticaDevolucion(id, centro), [id, centro]);
  // The money cap is what is still refundable (total − active refunds), not the total (cmr-be #651).
  const cap = refundCapOf(factura);
  const unallocated = unallocatedRefundOf(factura);
  const redondeo = legacyRefundCheck({
    net: neto,
    cap,
    legacy: !!factura.legacyNumber,
    everyLineHasAmount: seleccion.every((it) => lineSel(it) && !!precio[it.id]?.trim() && compSelDe(it).length === 0),
    largestLine: Math.max(0, ...seleccion.map((it) => (lineSel(it) ? refundDe(it) : 0))),
    tolerance: toleranceFrom(policy.state.kind === "ok" ? policy.state.data.config : null),
  });
  const excedeTotal = redondeo.exceeds;
  const shownLines = displayedLines(lines, redondeo.net);
  const gap = splitGap(lines, redondeo.net);

  // precio_base: trae los precios base de referencia de los productos de la factura.
  React.useEffect(() => {
    if (politica !== "precio_base") return;
    const faltan = Array.from(new Set(items.map((it) => String(it.productId)))).filter((p) => p && bases[p] == null);
    if (!faltan.length) return;
    Promise.all(faltan.map((p) => getPrecioBase(p, centro).then((r) => [p, r.basePrice] as const).catch(() => null)))
      .then((rs) => setBases((m) => ({ ...m, ...Object.fromEntries(rs.filter(Boolean) as [string, number][]) })));
  }, [politica, items, centro, bases]);

  async function confirmar() {
    if (!motivo.trim() || seleccion.length === 0 || busy || excedeTotal) return;
    setBusy(true);
    try {
      const payload: DevolverPayloadConProducto = {
        reason: motivo.trim(),
        policy: politica,
        ...reimbursementPayload(shownLines),
        items: seleccion.map((it) => {
          const comps = compSelDe(it).map((c) => {
            const key = ck(it.id, compKeyOf(c));
            return {
              // With an id, as before. Without one (legacy kits — cmr-be #705), the BE freezes the
              // line from what the invoice shows and matches it by product instead.
              ...(c.invoiceItemComponentId
                ? { invoiceItemComponentId: String(c.invoiceItemComponentId) }
                : { productId: String(c.productId) }),
              quantity: Number(compCant[key]),
              ...(compPrecio[key]?.trim() ? { refundedPrice: Number(compPrecio[key]) } : {}),
            };
          });
          return {
            invoiceItemId: it.id,
            ...(lineSel(it) ? (esEntrega(it) ? { sessions: Number(ses[it.id]) } : { quantity: Number(cant[it.id]) }) : {}),
            ...(precio[it.id]?.trim() ? { refundedPrice: Number(precio[it.id]) } : {}),
            ...(comps.length ? { componentes: comps } : {}),
          };
        }),
      };
      const out = (await devolverFactura(id, payload as unknown as DevolverPayload, centro)) as { roundingAdjustment?: number };
      const adj = Number(out?.roundingAdjustment ?? 0);
      toast.success(adj > 0 ? t("returnDoneRounded", { amount: money(adj) }) : t("returnDone"));
      // The split did not add up: the BE put it all on the first method; fix it in the refund's editor.
      const mismatch = mismatchOf(out);
      if (mismatch?.refundId) {
        toast.warning(t("returnSplitMismatch", { received: money(mismatch.received), expected: money(mismatch.expected) }));
        router.push(`/billing/invoices/${id}/returns/${mismatch.refundId}${centro ? `?centro=${centro}` : ""}`);
        return;
      }
      router.push(backHref);
    } catch (err) {
      toastError(err, tRoot);
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_20rem]">
      <section className="overflow-x-auto rounded-xl border bg-card shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-muted/60">
            <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-semibold">{tf("concept")}</th>
              <th className="px-3 py-2 text-right font-semibold">{t("colBilled")}</th>
              <th className="px-3 py-2 text-right font-semibold">{t("colAvailable")}</th>
              <th className="px-3 py-2 text-right font-semibold">{t("colReturn")}</th>
              <th className="px-3 py-2 text-right font-semibold">{t("colRefund")}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((it) => {
              const entrega = esEntrega(it);
              const disp = dispDe(it);
              const comps = compsDe(it);
              const base = bases[String(it.productId)];
              return (
                <React.Fragment key={it.id}>
                  <tr className="align-top">
                    <td className="px-3 py-2">
                      <span className="font-medium">{it.description ?? "—"}</span>
                      {entrega && <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-600 dark:text-sky-400">{t("byDelivery")}</span>}
                      {politica === "precio_base" && base != null && (
                        <span className="block text-[11px] text-muted-foreground">{t("basePriceRef", { v: money(base) })}</span>
                      )}
                      {comps.length > 0 && (
                        <button type="button" onClick={() => setExpanded((m) => ({ ...m, [it.id]: !m[it.id] }))} className="mt-1 block text-[11px] font-medium text-primary hover:underline">
                          {expanded[it.id] ? "▾ " : "▸ "}{t("returnComponents")} ({comps.length})
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                      {entrega ? n(it.sessions) : n(it.quantity)} × {money(it.unitPrice)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{disp}</td>
                    <td className="px-3 py-2 text-right">
                      <Input
                        type="number" min={0} max={disp} disabled={disp <= 0}
                        value={(entrega ? ses[it.id] : cant[it.id]) ?? ""}
                        onChange={(e) => onQtyChange(it, e.target.value)}
                        className="h-8 w-20 text-right tabular-nums" placeholder="0"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Input
                        type="number" min={0} placeholder={defaultRefund(it) ? defaultRefund(it).toFixed(2) : "0.00"}
                        value={precio[it.id] ?? ""}
                        onChange={(e) => { const v = e.target.value; setPrecio((m) => ({ ...m, [it.id]: v.trim() !== "" && Number(v) < 0 ? "0" : v })); }}
                        className="h-8 w-24 text-right tabular-nums"
                      />
                    </td>
                  </tr>
                  {expanded[it.id] && comps.map((c, ci) => {
                    const key = ck(it.id, compKeyOf(c));
                    return (
                      <tr key={compKeyOf(c) || `${it.id}::c${ci}`} className="bg-muted/20 text-xs">
                        <td className="px-3 py-1.5 pl-8">
                          {n(c.quantity)} · {c.name}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">{money(c.price)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{n(c.quantity)}</td>
                        <td className="px-3 py-1.5 text-right">
                          <Input type="number" min={0} max={n(c.quantity)} value={compCant[key] ?? ""} onChange={(e) => onCompQtyChange(it, c, e.target.value)} className="h-7 w-16 text-right tabular-nums" placeholder="0" />
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <Input type="number" min={0} value={compPrecio[key] ?? ""} onChange={(e) => { const v = e.target.value; setCompPrecio((m) => ({ ...m, [key]: v.trim() !== "" && Number(v) < 0 ? "0" : v })); }} className="h-7 w-20 text-right tabular-nums" placeholder={money(c.price)} />
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-6 h-fit">
        <div className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("policy")}</span>
            <Select value={politica} onValueChange={(v) => cambiarPolitica(v as "como_facturada" | "precio_base")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="como_facturada">{t("policyAsBilled")}</SelectItem>
                <SelectItem value="precio_base">{t("policyBasePrice")}</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("returnReason")}</span>
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={t("returnReason")} />
          </label>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">{t("returnRefund")}</span>
              {/* Quick starts, still editable (owner 1-dec-2026): as it was paid, or all to one method. */}
              <div className="flex gap-1">
                {(factura.payments ?? []).some((p) => !p.type || p.type === "pago") && (
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setLines(splitAsPaid(factura.payments ?? [], redondeo.net))}>
                    {t("returnSplitAsPaid")}
                  </Button>
                )}
                {lines.length > 1 && (
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setLines(allToOne(lines))}>
                    {t("returnSplitAllToOne")}
                  </Button>
                )}
              </div>
            </div>
            <RefundReimbursementsEditor
              lines={shownLines}
              onChange={setLines}
              formas={methods}
              target={Math.max(0, redondeo.net)}
              voided={[]}
            />
            {gap !== 0 && (
              <p className="text-xs text-warning-foreground tabular-nums">
                {t("returnSplitGap", { typed: money(Math.max(0, redondeo.net) + gap), net: money(Math.max(0, redondeo.net)) })}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-xs">
          {unallocated > 0 && (
            <p className="mb-3 rounded-md bg-warning/10 px-3 py-2 text-xs text-warning-foreground">
              {t("unallocatedRefund", { amount: money(unallocated), max: money(cap) })}
            </p>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{neto >= 0 ? t("netRefund") : t("netOwed")}</span>
            <span className={"text-xl font-bold tabular-nums " + (neto >= 0 ? "text-success-foreground" : "text-destructive")}>{money(Math.abs(redondeo.net))}</span>
          </div>
          {redondeo.adjustment > 0 && (
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">{t("legacyRoundingAdjustment", { amount: money(redondeo.adjustment) })}</p>
          )}
          {excedeTotal && (
            <p className="mt-2 text-xs text-destructive">{t("netExceedsRefundable", { max: money(cap) })}</p>
          )}
          <Button className="mt-3 w-full" disabled={busy || !motivo.trim() || seleccion.length === 0 || excedeTotal} onClick={confirmar}>
            {t("return")} ({seleccion.length})
          </Button>
        </div>
      </aside>
    </div>
  );
}
