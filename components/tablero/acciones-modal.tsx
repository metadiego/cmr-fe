"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { CitaFila } from "@/lib/api/agenda-dia";
import { facturarCita, nuevaFacturaAdicional } from "@/lib/api/facturas";
import { saveCallOrigin } from "@/lib/scheduling/call-origin";
import { useCan } from "@/hooks/use-can";
import { useSubmit } from "@/components/kit/use-submit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// An action item comes 100% from config: the `acciones` column's
// `render.actions` (stored in the DB). The FE renders whatever's there — nothing
// hardcoded. Admins add/remove/reorder actions without touching code.
export interface AccionItem {
  key: string;
  labelKey: string; // i18n key (humanized fallback if missing)
  icon?: string; // "edit" | "invoice" | "history" | … (cosmetic)
  kind?: string; // "link" → navigate to href; else → "soon" toast
  href?: string; // template with :pacienteId / :citaId placeholders
}

function iconFor(key?: string) {
  const cls = "size-4 text-muted-foreground";
  switch (key) {
    case "edit":
      return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cls}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>;
    case "invoice":
      return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cls}><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9.5 9.8a2.4 2 0 0 1 5 0c0 1.3-1.1 1.7-2.5 2.1s-2.5.8-2.5 2.1a2.4 2 0 0 0 5 0" /></svg>;
    case "history":
      return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cls}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 4v4h4M12 8v4l3 2" /></svg>;
    default:
      return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={cls}><circle cx="12" cy="12" r="9" /></svg>;
  }
}

function resolve(href: string, fila: CitaFila): string {
  return href
    .replace(":pacienteId", String(fila.pacienteId ?? ""))
    .replace(":citaId", String(fila.id));
}

export function AccionesModal({
  actions,
  fila,
  centroId,
  saveOrigin,
  volverHref,
}: {
  actions: AccionItem[];
  fila: CitaFila;
  centroId?: string;
  /** True on the call-center bridge day view: remembers this URL so the ficha can jump straight
   * back to the call mid-visit, instead of the agent hunting for the date/center again. */
  saveOrigin?: boolean;
  /** Override explícito de a dónde volver (p. ej. Frontdesk manda su propio slug de pestaña, que no
   * vive en la URL). Sin esto, se usa la URL ACTUAL (pathname+query) de quien invocó: "devolver a
   * quien llamó", no un destino fijo — este mismo modal se abre desde la ficha del paciente, la
   * agenda y Atención/Frontdesk por igual, y cada uno es un "quien llamó" distinto. Handoff
   * aterrizar-en-consulta-handoff-fe + corrección 02-oct (no solo Frontdesk). */
  volverHref?: string;
}) {
  const t = useTranslations("tableroBoard");
  const tRoot = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can } = useCan();
  const [open, setOpen] = React.useState(false);

  // "facturar" is billing, not just a soft-disabled kind: hide it outright for anyone without
  // factura.create (e.g. call-center operators — cc_operator carries no factura.* permission at
  // all), rather than showing a button that leads to a 403. The backend endpoint itself has no
  // guard yet (flagged to BE); this is defense at the one layer FE controls.
  // «Nueva factura» (facturar_adicional) is billing too: same rule.
  const BILLING_KINDS = new Set(["facturar", "facturar_adicional"]);
  const visibleActions = actions.filter((a) => !BILLING_KINDS.has(a.kind ?? "") || can("factura.create"));

  // Both billing kinds end the same way: close and open the invoice, coming back to whoever called.
  const openInvoice = (f: { id: string }) => {
    setOpen(false);
    const qsActual = searchParams.toString();
    const volver = volverHref ?? pathname + (qsActual ? `?${qsActual}` : "");
    const qp = new URLSearchParams();
    if (centroId) qp.set("centro", centroId);
    qp.set("volver", volver);
    router.push(`/billing/invoices/${f.id}?${qp.toString()}`);
  };
  // "Bill consultation": creates/fetches the appointment's MAIN draft invoice (idempotent).
  const { submitting: busy, submit: facturar } = useSubmit(() => facturarCita(String(fila.id), centroId), {
    onSuccess: (f) => openInvoice(f as { id: string }),
  });
  // «Nueva factura»: another invoice for the same visit, always a new draft (cmr-be #862). The 409 for a
  // visit with no main invoice yet toasts its labelKey (useSubmit → toastError).
  const { submitting: busyExtra, submit: facturarAdicional } = useSubmit(() => nuevaFacturaAdicional(String(fila.id), centroId), {
    onSuccess: (f) => openInvoice(f as { id: string }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          title={t("actionsTitle")}
          aria-label={t("actionsTitle")}
          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4">
            <circle cx="5" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="19" cy="12" r="1.5" />
          </svg>
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("actionsTitle")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-2 pt-2">
          {visibleActions.length === 0 && (
            <p className="px-1 py-3 text-sm text-muted-foreground">{t("noActions")}</p>
          )}
          {visibleActions.map((a) => {
            const cls = "flex items-center gap-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] px-4 py-3 text-left text-sm transition-colors hover:bg-muted disabled:opacity-50";
            if (a.kind === "link" && a.href) {
              return (
                <Link
                  key={a.key}
                  href={resolve(a.href, fila)}
                  onClick={() => {
                    if (saveOrigin) saveCallOrigin(window.location.pathname + window.location.search);
                    setOpen(false);
                  }}
                  className={cls}
                >
                  {iconFor(a.icon)}
                  {tRoot(a.labelKey)}
                </Link>
              );
            }
            if (a.kind === "facturar" || a.kind === "facturar_adicional") {
              const extra = a.kind === "facturar_adicional";
              return (
                <button key={a.key} type="button" onClick={() => (extra ? facturarAdicional() : facturar())} disabled={busy || busyExtra} className={cls}>
                  {iconFor(a.icon)}
                  {tRoot(a.labelKey)}
                </button>
              );
            }
            return (
              <button key={a.key} type="button" onClick={() => toast(tRoot(a.labelKey) + " — " + t("soon"))} className={cls}>
                {iconFor(a.icon)}
                {tRoot(a.labelKey)}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
