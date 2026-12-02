"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getTransferencia,
  rechazarTransferencia,
  cancelarTransferencia,
  getDestinosTransferencia,
  type TransferenciaDetalle,
  type TransferenciaItem,
  type DestinoTransferencia,
} from "@/lib/api/transferencias";
import { listProductos, type Producto } from "@/lib/api/inventario";
import { getCentrosDondePuedo, getMyCentros, type Centro } from "@/lib/api/centers";
import { canReceiveTransfer, canResolveTransfer, transferClinicName } from "@/lib/inventario/transfer-clinics";
import { useResource } from "@/hooks/use-resource";
import { useMe, isAdmin } from "@/hooks/use-me";
import { useCanInCenter } from "@/hooks/use-can-in-center";
import { ErrorState, LoadingPanel } from "@/components/kit/panel";
import { StatusBadge } from "@/components/kit/status-badge";
import { CloseTransferDialog } from "@/components/transfers/close-transfer-dialog";
import { ShellCrumb } from "@/components/shell-crumb";
import { Button } from "@/components/ui/button";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ReceptionReceive } from "./reception-receive";
import { ReceptionResolve } from "./reception-resolve";
import { ReceptionTrail } from "./reception-trail";

// One stock transfer between centers. The DESTINATION receives it line by line (received / rejected with
// reason / missing → «bajo observación»), later resolves the observation, or rejects it whole; the ORIGIN
// may cancel it while pending. Stock moves only on acceptance (cmr-be #818, handoff
// docs/specs/transferencias-entre-centros-con-aceptacion.md). Every closed transfer shows its trail.
export function TransferenciaRecibir({ id }: { id: string }) {
  const t = useTranslations("transferencias");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const router = useRouter();

  const { state, reload } = useResource<TransferenciaDetalle>(() => getTransferencia(id), [id]);
  const prodRes = useResource<Producto[]>(() => listProductos({}));
  const centrosRes = useResource<Centro[]>(() => getMyCentros());
  // The OTHER centers (with names) resolve the ORIGIN, which is not in the destination user's own centers.
  const destinosRes = useResource<DestinoTransferencia[]>(() => getDestinosTransferencia());
  const me = useMe();
  // Clinics where the person receives: the BE receives in the transfer's DESTINATION whatever the active one is.
  const receivableRes = useResource<Centro[]>(() => getCentrosDondePuedo("inventario.recibir"));
  const receivable = receivableRes.state.kind === "ok" ? receivableRes.state.data.map((c) => c.id) : [];

  const prodName = React.useMemo(() => {
    const m = new Map<string, string>();
    if (prodRes.state.kind === "ok") prodRes.state.data.forEach((p) => m.set(p.id, p.name));
    return m;
  }, [prodRes.state]);
  const centroNames = React.useMemo(() => {
    const m = new Map<string, string>();
    if (centrosRes.state.kind === "ok") centrosRes.state.data.forEach((c) => m.set(c.id, c.name));
    if (destinosRes.state.kind === "ok") destinosRes.state.data.forEach((d) => m.set(d.clinicId, d.name));
    return m;
  }, [centrosRes.state, destinosRes.state]);
  const centroName = (resolved: string | null | undefined, cid: string) =>
    transferClinicName(resolved, cid, (x) => centroNames.get(x)) ?? "—";
  const productName = (it: TransferenciaItem) => it.productoNombre ?? prodName.get(it.productId) ?? it.productId;

  const detalle = state.kind === "ok" ? state.data : null;
  const transfer = detalle?.transfer ?? null;
  const items = detalle?.items ?? [];

  const [done, setDone] = React.useState(false);
  const [rejecting, setRejecting] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);

  const esDestino = !!transfer && receivable.includes(transfer.destinationClinicId);
  const canCancelInSource = useCanInCenter("inventory.transfer", transfer?.sourceClinicId ?? null);
  const puedeCancelar =
    !!transfer &&
    !esDestino &&
    transfer.status === "pendiente" &&
    transfer.sourceClinicId !== transfer.destinationClinicId &&
    canCancelInSource === true;
  const admin = me.kind === "ok" && isAdmin(me.me);
  const puedeRecibir = !!transfer && (canReceiveTransfer(transfer, receivable) || (transfer.status === "pendiente" && admin));
  const puedeResolver =
    !!transfer && (canResolveTransfer(transfer, receivable) || (transfer.status === "en_observacion" && admin));

  const leave = (msg: string) => {
    setDone(true);
    toast.success(msg);
    router.push("/inventory/transfers");
  };

  if (state.kind === "loading") {
    return (
      <PageContainer>
        <LoadingPanel rows={4} />
      </PageContainer>
    );
  }
  if (state.kind === "fail" || !transfer || !detalle) {
    return (
      <PageContainer>
        <ErrorState message={tc("error")} />
        <Button variant="outline" size="sm" onClick={reload}>
          {tc("retry")}
        </Button>
      </PageContainer>
    );
  }

  const route = `${centroName(transfer.originName, transfer.sourceClinicId)} → ${centroName(transfer.destinationName, transfer.destinationClinicId)}`;
  return (
    <PageContainer>
      <ShellCrumb label={route} parents={[{ label: t("backToList"), href: "/inventory/transfers" }]} />
      <PageHeader title={route} description={transfer.reason} actions={<StatusBadge kind="stockTransfer" value={transfer.status} />} />

      {!esDestino && !admin && transfer.status === "pendiente" && (
        <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
          {t("soloDestino", { centro: centroName(transfer.destinationName, transfer.destinationClinicId) })}
        </p>
      )}

      {puedeRecibir ? (
        <ReceptionReceive
          transferId={id}
          tenant={transfer.destinationClinicId}
          items={items}
          productName={productName}
          onDone={leave}
          onRejectAll={() => setRejecting(true)}
          disabled={done}
        />
      ) : puedeResolver ? (
        <ReceptionResolve
          transferId={id}
          tenant={transfer.destinationClinicId}
          items={items}
          observationNote={transfer.observationNote}
          productName={productName}
          onDone={leave}
        />
      ) : (
        transfer.status === "pendiente" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{t("readonlyEnEspera")}</p>
            {puedeCancelar && (
              <Button variant="outline" disabled={done} onClick={() => setCancelling(true)}>
                {tRoot("transfers.incoming.cancelStock")}
              </Button>
            )}
          </div>
        )
      )}

      {transfer.status !== "pendiente" && <ReceptionTrail detail={detalle} productName={productName} />}

      <CloseTransferDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={t("rechazarTitle")}
        description={t("rechazarBody")}
        confirmLabel={t("rechazar")}
        recordKey={id}
        onConfirm={(reason) => rechazarTransferencia(id, { reason }, transfer.destinationClinicId)}
        onDone={() => leave(t("rechazadaOk"))}
      />
      <CloseTransferDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={tRoot("transfers.incoming.cancelStockTitle")}
        description={tRoot("transfers.incoming.cancelStockBody")}
        confirmLabel={tRoot("transfers.incoming.cancelStock")}
        recordKey={id}
        onConfirm={(reason) => cancelarTransferencia(id, reason, transfer.sourceClinicId)}
        onDone={() => leave(tRoot("transfers.incoming.cancelledStock"))}
      />
    </PageContainer>
  );
}
