"use client"

import * as React from "react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"

import {
  listIncomingTransfers,
  respondIncoming,
  type IncomingTransfer,
} from "@/lib/api/incoming-transfers"
import { toastError } from "@/lib/api/errors"
import { canAnswer, oldestFirst, recordOf } from "@/lib/transfers/incoming"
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
import { CloseTransferDialog } from "@/components/transfers/close-transfer-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageContainer, PageHeader } from "@/components/ui/page"

export const ACCEPT_PERMISSION = "invoice.transfer.accept"

// «Transferencias por aceptar» (cmr-be #813, handoff docs/specs/transferencias-entre-centros-con-aceptacion.md):
// one inbox for every patient move and package transfer waiting on a center the person accepts for, oldest
// first. Accept confirms first; Reject asks for the reason. Each answer goes to the DESTINATION center and
// reloads the list (an already-answered row answers notPending, which also reloads).
export function IncomingTransfers() {
  const t = useTranslations("transfers.incoming")
  const tRoot = useTranslations()
  const format = useFormatter()
  const confirm = useConfirm()
  const { can } = useCan()
  const allowed = can(ACCEPT_PERMISSION)

  const centersRes = useResource(() => centersWhere(ACCEPT_PERMISSION), [])
  const centers =
    centersRes.state.kind === "ok" && centersRes.state.data
      ? centersRes.state.data.map((c) => c.id)
      : null
  const centersKey = centers?.join(",") ?? ""
  const res = useResource<IncomingTransfer[] | null>(
    () =>
      centers
        ? listIncomingTransfers(centers, centers[0])
        : Promise.resolve(null),
    [centersKey]
  )
  const rows =
    res.state.kind === "ok" && res.state.data ? oldestFirst(res.state.data) : []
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
      await respondIncoming(row, "accept")
      toast.success(t("accepted"))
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
              const record = recordOf(row)
              const answerable = canAnswer(row, centers)
              return (
                <li
                  key={`${row.kind}:${row.id}`}
                  className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between"
                >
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
                          : t("kindTreatment")}
                      </Badge>
                    </div>
                    <p>
                      {row.patient ? (
                        <Link
                          href={`/patients/${row.patient.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {row.patient.name ?? "—"}
                        </Link>
                      ) : (
                        "—"
                      )}
                      {record && (
                        <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                          #{record}
                        </span>
                      )}
                    </p>
                    {row.items.length > 0 && (
                      <ul className="text-xs text-muted-foreground">
                        {row.items.map((it, i) => (
                          <li key={i} className="tabular-nums">
                            {it.product ??
                              tRoot(
                                "patients.centerTransfer.unnamedTreatment"
                              )}{" "}
                            · {t("sessions", { n: it.sessions })}
                          </li>
                        ))}
                      </ul>
                    )}
                    {row.reason && (
                      <p className="text-xs text-muted-foreground">
                        {row.reason}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {t("requested", {
                        when: format.dateTime(
                          new Date(row.requestedAt),
                          "dateAndTime"
                        ),
                        who: row.requestedBy?.name ?? "—",
                      })}
                      {` · ${t("sessions", { n: row.sessions })}`}
                    </p>
                  </div>
                  {answerable && (
                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === row.id}
                        onClick={() => setRejecting(row)}
                      >
                        {t("reject")}
                      </Button>
                      <Button
                        size="sm"
                        disabled={busyId === row.id}
                        onClick={() => void accept(row)}
                      >
                        {busyId === row.id
                          ? tRoot("common.saving")
                          : t("accept")}
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
      <CloseTransferDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={t("rejectTitle")}
        description={
          rejecting
            ? t("rejectBody", { patient: rejecting.patient?.name ?? "—" })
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
