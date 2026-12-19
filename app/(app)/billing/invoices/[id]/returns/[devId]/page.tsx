"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { PrinterIcon, Cancel01Icon, InvoiceIcon, Edit02Icon } from "@hugeicons/core-free-icons";

import { anularDevolucion, getFormasPago, type FormaPago } from "@/lib/api/facturas";
import { getRefundDetail, type RefundDetail } from "@/lib/api/refund-detail";
import { listMoneyPickerStaff } from "@/lib/api/personal";
import { reassignRefundUser, reassignRefundVoider } from "@/lib/api/reassign-user";
import { ReassignUserDialog } from "@/components/facturacion/reassign-user-dialog";
import { invoiceDetailHref } from "@/lib/facturacion/invoice-clinics";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { voidReasonMissing } from "@/lib/facturacion/void-reason-missing";
import { formatFechaSolo } from "@/lib/format/fecha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ShellCrumb } from "@/components/shell-crumb";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ReturnSummarySkeleton } from "@/components/facturacion/invoice-return-skeleton";
import { RefundEditorBody } from "@/components/facturacion/refund-editor-body";
import { RefundHistory } from "@/components/facturacion/refund-history";
import { RefundTotalDialog } from "@/components/facturacion/refund-total-dialog";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";

// «Ver devolución» — un EDITOR EN SU SITIO (BE PR #580, handoff
// .personal/handoff-editar-devolucion-completa.md), no solo una pantalla de lectura: el dueño, sobre
// esta misma pantalla, «tiene que ser abierto» — toda línea editable, avisos en línea que nunca
// bloquean salvo regla del centro. D-000028 conserva su id y su número aunque se edite. El recibo
// IMPRESO (botón «Imprimir») sigue en su propia ruta, sin tocar.
export default function DevolucionDetallePage() {
  const params = useParams<{ id: string; devId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const id = String(params.id);
  const devId = String(params.devId);
  const centro = search.get("centro") ?? undefined;
  const t = useTranslations("devoluciones");
  const tEstado = useTranslations("devoluciones.estado");
  const tRoot = useTranslations();
  const { can } = useCan();

  const { state, refresh } = useResource<RefundDetail>(() => getRefundDetail(id, devId, centro), [id, devId, centro]);
  const formasRes = useResource<FormaPago[]>(() => getFormasPago(centro), [centro]);
  const formas = formasRes.state.kind === "ok" ? formasRes.state.data : [];
  // «Atendido por» picks STAFF (refunds.user_id → staff.id) among who may serve a refund (lib/pickers/money-pickers.ts);
  // inactive ones are fetched; the current one always shows through the picker's `current`.
  const staffRes = useResource(() => listMoneyPickerStaff("refund", centro, { includeInactive: true }), [centro]);
  const staff = staffRes.state.kind === "ok" ? staffRes.state.data : [];

  // Bumped on every save: part of the editor body's `key`, so it remounts and re-seeds every field
  // from the freshly refetched detail instead of keeping stale typed-over state.
  const [saveCount, setSaveCount] = React.useState(0);
  const [reassign, setReassign] = React.useState(false);
  const [reassignVoider, setReassignVoider] = React.useState(false);
  const [totalOpen, setTotalOpen] = React.useState(false);
  function onSaved() {
    setSaveCount((n) => n + 1);
    refresh();
  }

  const [anular, setAnular] = React.useState(false);
  const [{ motivo }, setForm] = useDialogForm(() => ({ motivo: "" }), anular);
  const missing = voidReasonMissing({ reason: motivo }).map(() => t("anularReason"));
  const { submitting, submit } = useSubmit(() => anularDevolucion(id, devId, motivo.trim(), centro), {
    successMessage: t("anuladaOk"),
    onSuccess: () => {
      setAnular(false);
      refresh();
    },
  });

  const refund = state.kind === "ok" ? state.data : null;
  const backHref = `/billing/invoices/${id}${centro ? `?centro=${centro}` : ""}`;
  const printHref = `/billing/invoices/${id}/returns/${devId}/receipt${centro ? `?centro=${centro}` : ""}`;

  return (
    <PageContainer>
      {/* Top bar: Facturación general › Factura S… › Devolución D… (no in-page back link). */}
      <ShellCrumb
        label={refund ? t("crumb", { number: refund.displayNumber }) : t("verDevolucion")}
        parents={[
          {
            label: [tRoot("receipt.invoice"), refund?.invoiceNumber].filter(Boolean).join(" "),
            href: backHref,
          },
        ]}
      />

      {state.kind === "loading" ? (
        <ReturnSummarySkeleton />
      ) : state.kind === "fail" || !refund ? (
        <p className="text-sm text-destructive">{state.kind === "fail" ? state.message : tRoot("facturacion.notFound")}</p>
      ) : (
        <>
          <PageHeader
            title={refund.displayNumber}
            count={<Badge variant={refund.status === "anulada" ? "destructive" : "success"}>{tEstado.has(refund.status) ? tEstado(refund.status) : refund.status || "—"}</Badge>}
            actions={
              <div className="flex flex-wrap gap-2">
                {refund.status === "activa" && can("factura.refund.repair") && (
                  <Button variant="outline" size="sm" onClick={() => setTotalOpen(true)}>
                    <HugeiconsIcon icon={Edit02Icon} className="size-4" />
                    {tRoot("refund.total.action")}
                  </Button>
                )}
                <Button variant="outline" size="sm" asChild>
                  <Link href={printHref}>
                    <HugeiconsIcon icon={PrinterIcon} className="size-4" />
                    {t("imprimir")}
                  </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => router.push(invoiceDetailHref(id, centro))}>
                  <HugeiconsIcon icon={InvoiceIcon} className="size-4" />
                  {t("verFactura")}
                </Button>
                {refund.status === "activa" && can("factura.devolver") && (
                  <Button variant="outline" size="sm" onClick={() => setAnular(true)}>
                    <HugeiconsIcon icon={Cancel01Icon} className="size-4" />
                    {t("anular")}
                  </Button>
                )}
              </div>
            }
          />

          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>{tRoot.has(`devoluciones.tipo.${refund.type}`) ? t(`tipo.${refund.type}`) : refund.type}</span>
            <span>·</span>
            {refund.invoiceNumber && (
              <Link href={invoiceDetailHref(id, centro)} className="text-primary hover:underline">{t("fromInvoiceLabel")} {refund.invoiceNumber}</Link>
            )}
            <span>·</span>
            <span>{refund.patient?.displayName || "—"}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              {t("atendidoPor")}: <span className="text-foreground">{refund.userName || "—"}</span>
              {refund.status === "activa" && can("factura.refund.repair") && (
                <Button variant="ghost" size="icon" className="size-6" aria-label={tRoot("reassignUser.title")} title={tRoot("reassignUser.title")} onClick={() => setReassign(true)}>
                  <HugeiconsIcon icon={Edit02Icon} className="size-3.5" />
                </Button>
              )}
            </span>
          </p>
          <ReassignUserDialog
            picker="refund"
            open={reassign}
            onOpenChange={setReassign}
            recordId={refund.id}
            description={`${refund.displayNumber ?? ""} · ${refund.userName || "—"}`}
            currentUserId={refund.userId}
            currentUserName={refund.userName}
            centerId={centro}
            save={(userId) => reassignRefundUser(id, devId, userId, centro)}
            onDone={onSaved}
          />

          {refund.status === "anulada" && (
            <p className="text-sm text-destructive">
              <span className="inline-flex items-center gap-1">
                {t("anuladaInfo", { fecha: refund.cancelledAt ? formatFechaSolo(refund.cancelledAt) : "—", quien: refund.cancelledByName || "—" })}
                {can("factura.refund.repair") && (
                  <Button variant="ghost" size="icon" className="size-6" aria-label={tRoot("reassignUser.title")} title={tRoot("reassignUser.title")} onClick={() => setReassignVoider(true)}>
                    <HugeiconsIcon icon={Edit02Icon} className="size-3.5" />
                  </Button>
                )}
              </span>
              {refund.cancellationReason && <span className="block">{refund.cancellationReason}</span>}
            </p>
          )}
          {refund.status === "anulada" && (
            <ReassignUserDialog
              picker="refund"
              open={reassignVoider}
              onOpenChange={setReassignVoider}
              recordId={`${refund.id}:voider`}
              description={`${refund.displayNumber ?? ""} · ${refund.cancelledByName || "—"}`}
              currentUserId={refund.cancelledBy}
              currentUserName={refund.cancelledByName}
              centerId={centro}
              hint={tRoot("reassignUser.voiderHint")}
              save={(staffId) => reassignRefundVoider(id, devId, staffId, centro)}
              onDone={onSaved}
            />
          )}

          {refund.status === "activa" && can("factura.refund.repair") && (
            <RefundTotalDialog
              open={totalOpen}
              onOpenChange={setTotalOpen}
              detail={refund}
              formas={formas}
              invoiceId={id}
              devId={devId}
              centro={centro}
              onApplied={onSaved}
            />
          )}

          <Tabs defaultValue="editor" className="mt-2">
            <TabsList>
              <TabsTrigger value="editor">{t("editor.tabEditor")}</TabsTrigger>
              <TabsTrigger value="history">{t("editor.tabHistory")}</TabsTrigger>
            </TabsList>
            <TabsContent value="editor">
              {formasRes.state.kind !== "loading" && staffRes.state.kind !== "loading" && (
                <RefundEditorBody
                  key={`${refund.id}|${saveCount}`}
                  detail={refund}
                  formas={formas}
                  staff={staff}
                  invoiceId={id}
                  devId={devId}
                  centro={centro}
                  onSaved={onSaved}
                />
              )}
            </TabsContent>
            <TabsContent value="history">
              <RefundHistory invoiceId={id} devId={devId} centerId={centro} />
            </TabsContent>
          </Tabs>
        </>
      )}

      <FormDialog
        open={anular}
        onOpenChange={setAnular}
        size="md"
        title={t("anularTitle")}
        description={t("anularBody")}
        onSubmit={() => submit()}
        actions={[{ label: t("anular"), variant: "destructive", onClick: () => submit() }]}
        submitting={submitting}
        missing={missing}
      >
        <Field label={t("anularReason")} htmlFor="void-refund-reason" required>
          <Input
            id="void-refund-reason"
            value={motivo}
            onChange={(e) => setForm({ motivo: e.target.value })}
            // Voiding is irreversible: a habitual Enter after typing the reason must not fire it.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            placeholder={t("anularReason")}
            autoFocus
          />
        </Field>
      </FormDialog>
    </PageContainer>
  );
}
