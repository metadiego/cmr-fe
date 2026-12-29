"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon, UserSwitchIcon } from "@hugeicons/core-free-icons";

import { getPendientesEntrega, type PendienteEntrega } from "@/lib/api/frontdesk";
import { buscarPaciente, type PacienteBusqueda } from "@/lib/api/facturas";
import { getCenters, getMyCentros, type Centro } from "@/lib/api/centers";
import { simulateCenterTransfer, transferToCenter, type CenterTransferSimulation } from "@/lib/api/patient-center-transfer";
import { centerMoveItems, confirmedRecord, destinationCenters, transferBlock } from "@/lib/patients/center-transfer";
import { CenterTransferPreview } from "@/components/clientes/center-transfer-preview";
import { PatientCenterTransfers } from "@/components/clientes/patient-center-transfers";
import { withSamePersonQuestion } from "@/lib/patients/same-person-question";
import { useSamePersonQuestion } from "@/components/transfers/same-person-dialog";
import { CloseTransferDialog } from "@/components/transfers/close-transfer-dialog";
import { respondTreatmentTransfer } from "@/lib/api/incoming-transfers";
import {
  transferManyPackages,
  voidTransfer,
  listTransfers,
  type TreatmentTransfer,
  type TransferManyPayload,
} from "@/lib/api/treatment-transfers";
import {
  transferManyInvalid,
  transferManyItemInvalid,
  transferManyMissing,
  type TransferManyField,
} from "@/lib/facturacion/transfer-many-missing";
import { ApiError } from "@/lib/api/types";
import { apiErrorLabel, toastError } from "@/lib/api/errors";
import { autoAcceptFailedReason, ownerNotCopied, transferOutcome } from "@/lib/transfers/transfer-outcome";
import { callIfPermitted } from "@/lib/rbac/call-if-permitted";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { useMe } from "@/hooks/use-me";
import { useConfirm } from "@/components/kit/confirm-host";
import { useSubmit } from "@/components/kit/use-submit";
import { Panel, EmptyState, LoadingPanel } from "@/components/kit/panel";
import { Field, FormError } from "@/components/kit/field";
import { FormFooter } from "@/components/kit/form-footer";
import { StatusBadge } from "@/components/kit/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/kit/search-input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// "Transferir tratamiento" tab: move several pending packages to ONE destination in a single step
// (cmr-be #710, .personal/handoff-transferir-tratamiento-completo.md). Rebuilds the earlier
// one-package-at-a-time form (owner, via peer handoff 25-nov-2026): in Caguas it was so confusing that
// a new invoice got made instead of a transfer. The destination is searched ONCE, same as before —
// picking the SAME patient back is now how you move only the center (no separate "scope" picker:
// three buttons that could each be left wrong was exactly the confusion being fixed).
// The ONE door for moving a patient to another center too (owner 2-dec-2026, after rejecting a separate
// menu action; handoff docs/specs/pasar-paciente-a-otro-centro.md): the same patient + another center +
// every pending session goes through POST /patients/:id/transfer-to-center (destination chart found or
// created with the same record, hop ledger), previewed by its simulate first; the hops are listed here.
// A partial move sends `items[]` (cmr-be #809): the ticked packages with their sessions. With only
// patients.center.transfer, the destination is always this patient: another patient needs invoice.transfer.
export function FichaTransferirTratamiento({
  pacienteId,
  centro,
  onMoved,
}: {
  pacienteId: string;
  centro?: string;
  onMoved?: () => void;
}) {
  const t = useTranslations("patients.transferTreatment");
  const tRoot = useTranslations();
  const confirm = useConfirm();
  const { ask, dialog: samePersonDialog } = useSamePersonQuestion();
  const { can } = useCan();
  const me = useMe();
  const permissions = me.kind === "ok" ? me.me.permissions : [];
  const puedeVerPendientes = can("invoice.read");
  const pendRes = useResource<PendienteEntrega[]>(
    () => callIfPermitted(permissions, "invoice.read", () => getPendientesEntrega(pacienteId, centro), []),
    [pacienteId, centro, permissions.join(",")],
  );
  const pendientes = (pendRes.state.kind === "ok" ? pendRes.state.data : []).filter((p) => (p.pendiente ?? 0) > 0);

  const historyRes = useResource<TreatmentTransfer[]>(() => listTransfers(pacienteId, centro), [pacienteId, centro]);
  const history = historyRes.state.kind === "ok" ? historyRes.state.data : [];

  const canOtherPatient = can("invoice.transfer");
  const canCenterMove = can("patients.center.transfer");
  const selfOnly = !canOtherPatient;
  const [hopsKey, setHopsKey] = React.useState(0);
  const [cancelling, setCancelling] = React.useState<TreatmentTransfer | null>(null);
  const refreshAll = () => {
    pendRes.refresh();
    historyRes.refresh();
    onMoved?.();
  };

  // Any other active center (GET /centers), else the person's own centers if that list is not theirs to read.
  const centrosRes = useResource<Centro[]>(() => getCenters(1, 200).catch(() => getMyCentros()), []);
  const destinoCentros = destinationCenters(centrosRes.state.kind === "ok" ? centrosRes.state.data : [], centro);

  const [destPatient, setDestPatient] = React.useState<PacienteBusqueda | null>(null);
  const [patientQuery, setPatientQuery] = React.useState("");
  const [destClinicId, setDestClinicId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [advanced, setAdvanced] = React.useState(false);
  const [mode, setMode] = React.useState<"virtual" | "fisica">("virtual");
  const [sourceWarehouseId, setSourceWarehouseId] = React.useState("");
  const [destWarehouseId, setDestWarehouseId] = React.useState("");
  const [checked, setChecked] = React.useState<Record<string, boolean>>({});
  const [sessionsByPkg, setSessionsByPkg] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [failedPackageId, setFailedPackageId] = React.useState<string | null>(null);

  function resetDraft() {
    setDestPatient(null);
    setPatientQuery("");
    setDestClinicId("");
    setReason("");
    setError(null);
    setFailedPackageId(null);
  }

  // A different patient prop (navigated to another record): clear the draft, nothing of it applies.
  const [prevPid, setPrevPid] = React.useState(pacienteId);
  if (pacienteId !== prevPid) {
    setPrevPid(pacienteId);
    resetDraft();
  }

  // Default every pending package to checked, with its full pending count, whenever the pending LIST
  // itself changes (first load, or refreshed after a transfer) — not on every keystroke in its own row.
  const pendKey = pendientes.map((p) => `${p.id}:${p.pendiente}`).join(",");
  const [initializedFor, setInitializedFor] = React.useState("");
  if (pendKey !== initializedFor) {
    setInitializedFor(pendKey);
    const nextChecked: Record<string, boolean> = {};
    const nextSessions: Record<string, string> = {};
    for (const p of pendientes) {
      nextChecked[p.id] = true;
      nextSessions[p.id] = String(p.pendiente ?? 0);
    }
    setChecked(nextChecked);
    setSessionsByPkg(nextSessions);
  }

  const isSelf = selfOnly || (!!destPatient && String(destPatient.id) === String(pacienteId));
  const destinationPatientId = selfOnly ? pacienteId : destPatient?.id ? String(destPatient.id) : "";

  // Debounced patient search, only while picking (none chosen yet).
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  React.useEffect(() => {
    const h = setTimeout(() => setDebouncedQuery(patientQuery), 250);
    return () => clearTimeout(h);
  }, [patientQuery]);
  const term = debouncedQuery.trim();
  const searchRes = useResource<PacienteBusqueda[]>(
    () => (!destPatient && term.length >= 2 ? buscarPaciente(term, centro) : Promise.resolve([])),
    [destPatient, term, centro],
  );
  const searchResults = term.length >= 2 ? (searchRes.state.kind === "ok" ? searchRes.state.data : []) : [];
  const searching = searchRes.state.kind === "loading" && term.length >= 2;
  const patientName = (p: PacienteBusqueda) => (p.displayName || `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim()) || "—";

  const checkedPackages = pendientes.filter((p) => checked[p.id]);
  const checkedCount = checkedPackages.length;
  const warehousesWanted = mode === "fisica";

  // Same patient, another center: the center move, simulated first. Total → no items; partial → the
  // ticked packages; nothing ticked → an empty list that is never sent (the packages show as missing).
  const centerMove = isSelf && canCenterMove;
  const moveItems = centerMoveItems(
    pendientes.map((p) => ({ id: p.id, pending: p.pendiente ?? 0 })),
    checked,
    sessionsByPkg,
  );
  const itemsValid =
    !moveItems || (moveItems.length > 0 && checkedPackages.every((p) => !transferManyItemInvalid(sessionsByPkg[p.id] ?? "", p.pendiente ?? 0)));
  const itemsKey = moveItems ? moveItems.map((i) => `${i.packageId}:${i.sessions}`).join(",") : "all";
  const [debouncedItemsKey, setDebouncedItemsKey] = React.useState(itemsKey);
  React.useEffect(() => {
    const h = setTimeout(() => setDebouncedItemsKey(itemsKey), 300);
    return () => clearTimeout(h);
  }, [itemsKey]);
  const simulateNow = centerMove && !!destClinicId && destClinicId !== centro && itemsValid && debouncedItemsKey === itemsKey;
  const simRes = useResource<CenterTransferSimulation | null>(
    () => (simulateNow ? simulateCenterTransfer(pacienteId, { centerId: destClinicId, items: moveItems }, centro) : Promise.resolve(null)),
    [simulateNow, destClinicId, pacienteId, centro, debouncedItemsKey],
  );
  const sim = simRes.state.kind === "ok" ? simRes.state.data : null;
  const simBlock = transferBlock(sim);
  const centerMoveReason = !centerMove || !destClinicId || !itemsValid
    ? null
    : simBlock?.key === "heldByOther"
      ? tRoot("patients.centerTransfer.heldByOther", { center: simBlock.center, names: simBlock.names })
      : simBlock?.key === "duplicateCharts"
        ? tRoot("patients.centerTransfer.duplicateCharts", { center: simBlock.center, n: simBlock.n })
        : simRes.state.kind === "loading" || (itemsValid && debouncedItemsKey !== itemsKey)
          ? tRoot("patients.centerTransfer.simulating")
          : simRes.state.kind === "fail"
            ? tRoot("patients.centerTransfer.simulateFailed")
            : null;

  const fieldLabel: Record<TransferManyField, string> = {
    destination: t("destinationPatient"),
    clinic: t("destinationClinic"),
    packages: t("packagesTitle"),
    reason: t("reason"),
  };
  const missing = transferManyMissing({
    destinationPatientId,
    isSelf,
    destinationClinicId: destClinicId,
    reason,
    checkedCount,
  })
    // A center move with nothing pending still creates or uses the chart there.
    .filter((f) => !(f === "packages" && centerMove && pendientes.length === 0))
    .map((f) => fieldLabel[f]);
  const problem = transferManyInvalid({
    isSelf,
    destinationClinicId: destClinicId,
    currentClinicId: centro,
    checkedItems: checkedPackages.map((p) => ({ sessions: sessionsByPkg[p.id] ?? "", pending: p.pendiente ?? 0 })),
  });
  const reasonText =
    problem === "sessionsOutOfRange" ? t("sessionsOutOfRange") : problem === "sameDestination" ? t("sameDestination") : centerMoveReason;
  const blocked = problem != null || centerMoveReason != null || (!centerMove && warehousesWanted && (!sourceWarehouseId || !destWarehouseId));

  const centerSubmit = useSubmit(
    async () => {
      if (!sim) throw new Error(tRoot("patients.centerTransfer.simulating"));
      const out = await withSamePersonQuestion(
        (d) => transferToCenter(pacienteId, { centerId: destClinicId, items: moveItems, reason: reason.trim(), ...d }, centro),
        ask,
      );
      // null = the question was closed: nothing moved and the draft stays.
      return out && { out, center: sim.destination.name };
    },
    {
      onSuccess: (moved) => {
        if (!moved) return;
        const { out, center } = moved;
        // cmr-be #813: the move may wait for the destination to accept it (status «pendiente»); since #882 the
        // destination decides, and «aplicada» means done now. A failed auto-accept is a notice, not an error.
        const outcome = transferOutcome([out.status], out.warnings);
        const pending = outcome !== "applied";
        if (outcome === "autoAcceptFailed") toast.warning(tRoot("transfers.autoAcceptFailed"), { description: autoAcceptFailedReason(out.warnings) ?? undefined });
        else toast.success(tRoot(pending ? "patients.centerTransfer.requested" : "patients.centerTransfer.done", { center, record: confirmedRecord(out.chart) ?? "—" }), {
          action: !pending && out.chart.id
            ? { label: tRoot("patients.centerTransfer.openChart"), onClick: () => window.location.assign(`/patients/${out.chart.id}`) }
            : undefined,
        });
        if (ownerNotCopied(out.warnings)) toast.warning(tRoot("patients.centerTransfer.ownerNotSet"));
        resetDraft();
        pendRes.refresh();
        historyRes.refresh();
        setHopsKey((n) => n + 1);
        onMoved?.();
      },
      onError: (err) => {
        setError(apiErrorLabel(err, tRoot));
        setFailedPackageId(err instanceof ApiError && typeof err.data?.packageId === "string" ? err.data.packageId : null);
        return true;
      },
    },
  );

  const { submitting, submit } = useSubmit(
    async () => {
      const payload: TransferManyPayload = {
        items: checkedPackages.map((p) => ({ paqueteId: p.id, sesiones: Number(sessionsByPkg[p.id] ?? p.pendiente ?? 0) })),
        pacienteDestinoId: destinationPatientId,
        ...(isSelf ? { clinicDestinoId: destClinicId } : {}),
        motivo: reason.trim(),
        modo: mode,
        ...(mode === "fisica" ? { almacenOrigenId: sourceWarehouseId, almacenDestinoId: destWarehouseId } : {}),
      };
      return transferManyPackages(payload, centro);
    },
    {
      onSuccess: (r) => {
        const outcome = transferOutcome((r.transferencias ?? []).map((x) => x.status), r.warnings);
        const n = r.transferencias?.length ?? checkedCount;
        const patient = destPatient ? patientName(destPatient) : "";
        if (outcome === "autoAcceptFailed") toast.warning(tRoot("transfers.autoAcceptFailed"), { description: autoAcceptFailedReason(r.warnings) ?? undefined });
        else toast.success(t(outcome === "pending" ? "doneManyPending" : "doneMany", { n, patient }));
        resetDraft();
        pendRes.refresh();
        historyRes.refresh();
      },
      onError: (err) => {
        setError(apiErrorLabel(err, tRoot));
        setFailedPackageId(err instanceof ApiError && typeof err.data?.paqueteId === "string" ? err.data.paqueteId : null);
        return true;
      },
    },
  );

  async function onVoid(tr: TreatmentTransfer) {
    if (!(await confirm({ title: t("voidConfirmTitle"), description: t("voidConfirmBody"), confirmLabel: t("void"), destructive: true }))) return;
    try {
      await voidTransfer(tr.id, centro);
      toast.success(t("voidOk"));
      pendRes.refresh();
      historyRes.refresh();
    } catch (err) {
      toastError(err, tRoot);
    }
  }

  return (
    <div className="space-y-6">
      {samePersonDialog}
      <Panel title={t("title")} description={t("help")}>
        <div className="grid gap-6 p-5 lg:grid-cols-2">
          {/* Packages: every pending one, all checked by default */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{t("packagesTitle")}</h3>
              {pendientes.length > 0 && (
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setChecked(Object.fromEntries(pendientes.map((p) => [p.id, true])))}
                  >
                    {t("checkAll")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setChecked(Object.fromEntries(pendientes.map((p) => [p.id, false])))}
                  >
                    {t("checkNone")}
                  </Button>
                </div>
              )}
            </div>
            {pendRes.state.kind === "loading" && <LoadingPanel rows={3} />}
            {!puedeVerPendientes && pendRes.state.kind === "ok" ? (
              <EmptyState>{t("noPermissionPending")}</EmptyState>
            ) : (
              pendRes.state.kind === "ok" && pendientes.length === 0 && <EmptyState>{t("noPending")}</EmptyState>
            )}
            {pendientes.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {pendientes.map((p) => {
                  const isChecked = checked[p.id] ?? false;
                  const pending = p.pendiente ?? 0;
                  const sessionsVal = sessionsByPkg[p.id] ?? String(pending);
                  const invalidRow = isChecked && transferManyItemInvalid(sessionsVal, pending);
                  const invoiceRef = p.invoiceNumber ?? p.legacyReference ?? "—";
                  return (
                    <li
                      key={p.id}
                      className={"flex items-center gap-3 px-3 py-2 " + (p.id === failedPackageId ? "bg-destructive/5" : "")}
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={(v) => setChecked((c) => ({ ...c, [p.id]: v === true }))}
                        aria-label={p.productoNombre ?? p.sku ?? undefined}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{p.productoNombre ?? p.sku ?? "—"}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {invoiceRef} · {t("pendingN", { n: pending, total: p.totalSessions ?? 0 })}
                        </span>
                      </div>
                      <Input
                        type="number"
                        min={1}
                        max={pending || undefined}
                        className="w-20 shrink-0"
                        value={sessionsVal}
                        disabled={!isChecked}
                        aria-invalid={invalidRow}
                        onChange={(e) => setSessionsByPkg((s) => ({ ...s, [p.id]: e.target.value }))}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Destination: searched once; picking yourself back means "only the center changes" */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">{selfOnly ? t("destinationClinic") : t("destinationPatient")}</h3>
            {!selfOnly && (
            <Field label={t("destinationPatient")} htmlFor={destPatient ? undefined : "transfer-patient-search"} required>
              {destPatient ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border bg-accent/40 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {patientName(destPatient)}
                      {isSelf && <span className="font-normal text-muted-foreground">{t("selfSuffix")}</span>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{destPatient.medicalRecordNumber ? `#${destPatient.medicalRecordNumber}` : ""}</span>
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => setDestPatient(null)}>
                    {t("changeSelection")}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <SearchInput id="transfer-patient-search" value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} placeholder={t("searchPatientPlaceholder")} />
                  <div className="max-h-48 space-y-1 overflow-y-auto">
                    {term.length < 2 && <p className="py-2 text-center text-xs text-muted-foreground">{t("searchHint")}</p>}
                    {searching && <p className="py-2 text-center text-xs text-muted-foreground">{tRoot("common.loading")}</p>}
                    {term.length >= 2 && !searching && searchResults.length === 0 && (
                      <p className="py-2 text-center text-xs text-muted-foreground">{tRoot("common.noResults")}</p>
                    )}
                    {searchResults.map((p) => {
                      const self = String(p.id) === String(pacienteId);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setDestPatient(p)}
                          className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm hover:bg-accent"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {patientName(p)}
                              {self && <span className="font-normal text-muted-foreground">{t("selfSuffix")}</span>}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">{p.medicalRecordNumber ? `#${p.medicalRecordNumber}` : ""}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </Field>
            )}

            {isSelf && (
              <Field label={t("destinationClinic")} htmlFor="transfer-clinic" hint={t("sameSelfHint")} required>
                <Select value={destClinicId || undefined} onValueChange={setDestClinicId}>
                  <SelectTrigger id="transfer-clinic"><SelectValue placeholder={t("chooseClinic")} /></SelectTrigger>
                  <SelectContent>
                    {destinoCentros.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {centerMove && destClinicId && sim && <CenterTransferPreview sim={sim} />}

            <Field label={t("reason")} htmlFor="transfer-reason" required>
              <Textarea id="transfer-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("reasonPlaceholder")} rows={2} />
            </Field>

            {!centerMove && (
            <Collapsible open={advanced} onOpenChange={setAdvanced}>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="h-7 px-0">{t("advancedOptions")}</Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-3 pt-2">
                <Field label={t("mode")}>
                  <div className="flex gap-2">
                    {(["virtual", "fisica"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={"flex-1 rounded-md border px-3 py-2 text-left text-sm " + (mode === m ? "border-primary bg-primary/10" : "hover:bg-muted")}
                      >
                        <span className="block font-medium">{t(m)}</span>
                        <span className="block text-[11px] text-muted-foreground">{t(`${m}Help`)}</span>
                      </button>
                    ))}
                  </div>
                </Field>

                {warehousesWanted && (
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={t("sourceWarehouse")} htmlFor="transfer-src-wh" required>
                      <Input id="transfer-src-wh" value={sourceWarehouseId} onChange={(e) => setSourceWarehouseId(e.target.value)} />
                    </Field>
                    <Field label={t("destinationWarehouse")} htmlFor="transfer-dst-wh" required>
                      <Input id="transfer-dst-wh" value={destWarehouseId} onChange={(e) => setDestWarehouseId(e.target.value)} />
                    </Field>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
            )}

            <FormError message={error} />
            <FormFooter
              primary={
                centerMove
                  ? { label: tRoot("patients.centerTransfer.confirm"), onClick: () => centerSubmit.submit() }
                  : { label: t("confirmMany", { n: checkedCount }), onClick: () => submit() }
              }
              missing={missing}
              reason={reasonText}
              blocked={blocked}
              submitting={submitting || centerSubmit.submitting}
            />
          </section>
        </div>
      </Panel>

      <PatientCenterTransfers patientId={pacienteId} centerId={centro} reloadKey={hopsKey} onChanged={refreshAll} />

      <Panel title={t("historyTitle")}>
        {historyRes.state.kind === "loading" ? (
          <LoadingPanel rows={3} />
        ) : history.length === 0 ? (
          <EmptyState>{t("historyEmpty")}</EmptyState>
        ) : (
          <ul className="divide-y">
            {history.map((tr) => (
              <li key={tr.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <HugeiconsIcon icon={tr.destinationPatientId ? UserSwitchIcon : ArrowRight01Icon} className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate">
                    {tr.sessions} · {new Date(tr.createdAt).toISOString().slice(0, 10)} {tr.reason ? `· ${tr.reason}` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <StatusBadge kind="transfer" value={tr.status} />
                  {tr.status === "aplicada" && (
                    <Button variant="ghost" size="sm" onClick={() => onVoid(tr)}>
                      {t("void")}
                    </Button>
                  )}
                  {tr.status === "pendiente" && canOtherPatient && (
                    <Button variant="ghost" size="sm" onClick={() => setCancelling(tr)}>
                      {tRoot("patients.centerTransfer.cancelMove")}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <CloseTransferDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={tRoot("patients.centerTransfer.cancelTitle")}
        confirmLabel={tRoot("patients.centerTransfer.cancelMove")}
        recordKey={cancelling?.id ?? null}
        onConfirm={(r) => (cancelling ? respondTreatmentTransfer(cancelling.id, "cancel", r, cancelling.sourceClinicId) : Promise.reject(new Error("—")))}
        onDone={() => {
          toast.success(tRoot("patients.centerTransfer.cancelled"));
          refreshAll();
        }}
      />
    </div>
  );
}
