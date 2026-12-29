"use client"

import * as React from "react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import {
  listIncomingTransfers,
  listOutgoingTransfers,
  respondIncoming,
  type IncomingTransfer,
} from "@/lib/api/incoming-transfers"
import { toastError } from "@/lib/api/errors"
import {
  ACCEPT_PERMISSION,
  RECEIVE_PERMISSION,
  canAnswer,
  itemAmount,
  oldestFirst,
  recordOf,
} from "@/lib/transfers/incoming"
import { ownerNotCopied } from "@/lib/transfers/transfer-outcome"
import { withSamePersonQuestion } from "@/lib/patients/same-person-question"
import { clinicFilterChoice, topBarSelection } from "@/lib/clinic-read-scope"
import { getActiveCentro, isClinicViewAll } from "@/lib/tenant"
import { centersWhere } from "@/hooks/use-can-in-center"
import { useCan } from "@/hooks/use-can"
import { useResource } from "@/hooks/use-resource"
import { useConfirm } from "@/components/kit/confirm-host"
import {
  EmptyState,
  ErrorState,
  LoadingPanel,
  Panel,
} from "@/components/kit/panel"
import { StatusBadge } from "@/components/kit/status-badge"
import { useSamePersonQuestion } from "@/components/transfers/same-person-dialog"
import { CloseTransferDialog } from "@/components/transfers/close-transfer-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageContainer, PageHeader } from "@/components/ui/page"

type T = ReturnType<typeof useTranslations>

/** One compact row, shared by the inbox and the read-only outbox below it: source → destination, kind,
 *  patient, lines, reason, who/when asked. `right` is the inbox's actions or the outbox's status badge. */
function TransferRow({
  row,
  t,
  tRoot,
  format,
  right,
}: {
  row: IncomingTransfer
  t: T
  tRoot: T
  format: ReturnType<typeof useFormatter>
  right?: React.ReactNode
}) {
  const record = recordOf(row)
  const stock = row.kind === "inventory"
  const observed = row.status === "en_observacion"
  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>{row.source.center ?? "—"}</span>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            className="size-3.5 text-muted-foreground"
          />
          <span>{row.destination.center ?? "—"}</span>
          <Badge variant="outline">
            {row.kind === "patient_move"
              ? t("kindPatientMove")
              : stock
                ? t("kindInventory")
                : t("kindTreatment")}
          </Badge>
          {observed && <StatusBadge kind="stockTransfer" value={row.status} />}
        </div>
        {row.patient && (
          <p>
            <Link
              href={`/patients/${row.patient.id}`}
              className="font-medium text-primary hover:underline"
            >
              {row.patient.name ?? "—"}
            </Link>
            {record && (
              <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                #{record}
              </span>
            )}
          </p>
        )}
        {row.items.length > 0 && (
          <ul className="text-xs text-muted-foreground">
            {row.items.map((it, i) => {
              const amount = itemAmount(it)
              return (
                <li key={i} className="tabular-nums">
                  {it.product ?? tRoot("patients.centerTransfer.unnamedTreatment")}{" "}
                  ·{" "}
                  {amount.unit === "quantity"
                    ? t("quantity", { n: amount.n })
                    : t("sessions", { n: amount.n })}
                </li>
              )
            })}
          </ul>
        )}
        {row.reason && (
          <p className="text-xs text-muted-foreground">{row.reason}</p>
        )}
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("requested", {
            when: format.dateTime(new Date(row.requestedAt), "dateAndTime"),
            who: row.requestedBy?.name ?? "—",
          })}
          {!stock && ` · ${t("sessions", { n: row.sessions })}`}
        </p>
      </div>
      {right}
    </li>
  )
}

/** The outbox's badge: what the SENDING center sees instead of Recibir/Rechazar — read-only
 *  (cmr-be #820). */
function OutgoingBadge({ row, t }: { row: IncomingTransfer; t: T }) {
  if (row.status === "en_observacion")
    return <StatusBadge kind="stockTransfer" value={row.status} />
  return (
    <Badge variant="warning" className="shrink-0">
      {t("outgoingPending")}
    </Badge>
  )
}

// «Transferencias por aceptar» (cmr-be #813, handoff docs/specs/transferencias-entre-centros-con-aceptacion.md):
// one inbox for every patient move and package transfer waiting on a center the person accepts for, oldest
// first. Accept confirms first; Reject asks for the reason. Each answer goes to the DESTINATION center and
// reloads the list (an already-answered row answers notPending, which also reloads). Below it, a read-only
// outbox (cmr-be #820): what the SAME centers sent and still waits on the other side — never Recibir/
// Rechazar there, since that center is the one SENDING, not the one answering.
export function IncomingTransfers() {
  const t = useTranslations("transfers.incoming")
  const tRoot = useTranslations()
  const format = useFormatter()
  const confirm = useConfirm()
  const { ask, dialog: samePersonDialog } = useSamePersonQuestion()
  const { can } = useCan()
  // Patient moves and treatments are answered with invoice.transfer.accept, stock with inventory.receive
  // (cmr-be #815); the BE filters each kind by its own permission, so the list asks for the union.
  const allowed = can(ACCEPT_PERMISSION) || can(RECEIVE_PERMISSION)
  const centersRes = useResource(
    () =>
      Promise.all([
        centersWhere(ACCEPT_PERMISSION),
        centersWhere(RECEIVE_PERMISSION),
      ]).then(([a, r]) =>
        a === null && r === null
          ? null
          : {
              accept: (a ?? []).map((c) => c.id),
              receive: (r ?? []).map((c) => c.id),
            }
      ),
    []
  )
  const byPerm = centersRes.state.kind === "ok" ? centersRes.state.data : null
  const centers = byPerm
    ? [...new Set([...byPerm.accept, ...byPerm.receive])]
    : null
  const answerCenters = {
    [ACCEPT_PERMISSION]: byPerm?.accept ?? null,
    [RECEIVE_PERMISSION]: byPerm?.receive ?? null,
  }
  // The inbox always respects the top bar (Bayamón / Caguas / Ambos), never every readable center
  // regardless of it (cmr-be #820): an admin on one center must not see the OTHER center's rows.
  const active = getActiveCentro()
  const viewAll = isClinicViewAll()
  const selected = topBarSelection(viewAll, active)
  const choice = centers ? clinicFilterChoice(centers, selected, active) : null
  const choiceKey = choice?.join(",") ?? ""
  const res = useResource<IncomingTransfer[] | null>(
    () =>
      choice ? listIncomingTransfers(choice, choice[0]) : Promise.resolve(null),
    [choiceKey]
  )
  const rows =
    res.state.kind === "ok" && res.state.data ? oldestFirst(res.state.data) : []
  const outgoingRes = useResource<IncomingTransfer[]>(
    () => (choice ? listOutgoingTransfers(choice, choice[0]) : Promise.resolve([])),
    [choiceKey]
  )
  const outgoingRows =
    outgoingRes.state.kind === "ok" ? oldestFirst(outgoingRes.state.data) : []
  const loading =
    centersRes.state.kind === "loading" || res.state.kind === "loading"

  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [rejecting, setRejecting] = React.useState<IncomingTransfer | null>(
    null
  )

  async function accept(row: IncomingTransfer) {
    const ok = await confirm({
      title: t("acceptTitle"),
      description: t("acceptBody", {
        patient: row.patient?.name ?? "—",
        center: row.destination.center ?? "—",
      }),
      confirmLabel: t("accept"),
    })
    if (!ok) return
    setBusyId(row.id)
    try {
      const warnings = await withSamePersonQuestion(
        (d) => respondIncoming(row, "accept", undefined, d),
        ask
      )
      // null = the question was closed: nothing was accepted.
      if (!warnings) return
      toast.success(t("accepted"))
      if (ownerNotCopied(warnings))
        toast.warning(tRoot("patients.centerTransfer.ownerNotSet"))
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setBusyId(null)
      res.refresh()
    }
  }

  if (!allowed)
    return (
      <PageContainer>
        <p className="text-sm text-muted-foreground">
          {tRoot("common.forbidden")}
        </p>
      </PageContainer>
    )

  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("help")} />
      <Panel title={t("listTitle", { n: rows.length })}>
        {loading ? (
          <LoadingPanel rows={3} />
        ) : centersRes.state.kind === "ok" && centersRes.state.data === null ? (
          <ErrorState message={t("loadFailed")} />
        ) : res.state.kind === "fail" ? (
          <ErrorState message={t("loadFailed")} />
        ) : rows.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => {
              const answerable = canAnswer(row, answerCenters)
              const stock = row.kind === "inventory"
              const observed = row.status === "en_observacion"
              const busy = busyId === row.id
              const right = answerable ? (
                observed ? (
                  <Button size="sm" asChild className="shrink-0">
                    <Link href={`/inventory/transfers/${row.id}`}>
                      {t("resolve")}
                    </Link>
                  </Button>
                ) : (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => setRejecting(row)}
                    >
                      {t("reject")}
                    </Button>
                    {stock ? (
                      // Stock is received on its own screen: per-line quantities and what happens to the rest.
                      <Button size="sm" asChild>
                        <Link href={`/inventory/transfers/${row.id}`}>
                          {t("receive")}
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void accept(row)}
                      >
                        {busy ? tRoot("common.saving") : t("accept")}
                      </Button>
                    )}
                  </div>
                )
              ) : undefined
              return (
                <TransferRow
                  key={`${row.kind}:${row.id}`}
                  row={row}
                  t={t}
                  tRoot={tRoot}
                  format={format}
                  right={right}
                />
              )
            })}
          </ul>
        )}
      </Panel>
      {outgoingRows.length > 0 && (
        <Panel title={t("outgoingTitle")}>
          <ul className="divide-y">
            {outgoingRows.map((row) => (
              <TransferRow
                key={`${row.kind}:${row.id}`}
                row={row}
                t={t}
                tRoot={tRoot}
                format={format}
                right={<OutgoingBadge row={row} t={t} />}
              />
            ))}
          </ul>
        </Panel>
      )}
      {samePersonDialog}
      <CloseTransferDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={t("rejectTitle")}
        description={
          rejecting
            ? t("rejectBody", {
                patient:
                  rejecting.patient?.name ??
                  rejecting.items
                    .map((it) => it.product)
                    .filter(Boolean)
                    .join(", ") ??
                  "—",
              })
            : undefined
        }
        confirmLabel={t("reject")}
        recordKey={rejecting?.id ?? null}
        onConfirm={(reason) =>
          rejecting
            ? respondIncoming(rejecting, "reject", reason)
            : Promise.reject(new Error("—"))
        }
        onDone={() => {
          toast.success(t("rejected"))
          res.refresh()
        }}
      />
    </PageContainer>
  )
}
