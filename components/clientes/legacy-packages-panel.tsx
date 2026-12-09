"use client"

import * as React from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import {
  getLegacyPackages,
  getLegacyPackagesWindow,
  type LegacyPackage,
} from "@/lib/api/legacy-packages"
import { useResource } from "@/hooks/use-resource"
import { useCanInCenter } from "@/hooks/use-can-in-center"
import { Button } from "@/components/ui/button"
import { Panel, RecordTable, Th, Td } from "@/components/kit/panel"
import { LegacyPackageCorrectDialog } from "@/components/clientes/legacy-package-correct-dialog"

// «Paquetes del legado» on the patient RECORD (owner 2-dec-2026: reception corrects them «sin llamar a
// nadie»; handoff docs/specs/corregir-paquetes-del-legado-desde-la-ficha.md). Only for who holds
// frontdesk.legacy_packages.correct in the patient's center, only when the patient has legacy packages.
// The record is opened on purpose, unlike patient-desk, where this got in the way of the day (removed
// 28-nov). «Corregir» shows only on a `correctable` package while the center's window is open; closed,
// it says so and links to Configuración for who may open it. `correctable` is a capability, not a sign
// that anything is wrong.
export function LegacyPackagesPanel({
  patientId,
  centerId,
}: {
  patientId: string
  centerId?: string
}) {
  const t = useTranslations("legacyPackages")
  const canCorrect =
    useCanInCenter("frontdesk.legacy_packages.correct", centerId) === true
  const canConfigure =
    useCanInCenter("frontdesk.legacy_packages.configure", centerId) === true
  const [correcting, setCorrecting] = React.useState<LegacyPackage | null>(null)

  const packagesRes = useResource<LegacyPackage[]>(
    () =>
      canCorrect ? getLegacyPackages(patientId, centerId) : Promise.resolve([]),
    [patientId, centerId, canCorrect]
  )
  const packages = packagesRes.state.kind === "ok" ? packagesRes.state.data : []
  const windowRes = useResource(
    () =>
      canCorrect && centerId && packages.length > 0
        ? getLegacyPackagesWindow(centerId)
        : Promise.resolve(null),
    [canCorrect, centerId, packages.length > 0]
  )
  const windowOpen =
    windowRes.state.kind === "ok" && windowRes.state.data?.open === true
  const windowKnown =
    windowRes.state.kind === "ok" && windowRes.state.data != null

  if (!canCorrect || packages.length === 0) return null

  return (
    <>
      <Panel title={t("title")}>
        {windowKnown && !windowOpen && (
          <p className="border-b px-5 py-2.5 text-xs text-muted-foreground">
            {t("windowClosed")}{" "}
            {canConfigure && (
              <Link
                href="/configuration/legacy-packages"
                className="font-medium text-primary hover:underline"
              >
                {t("openWindow")}
              </Link>
            )}
          </p>
        )}
        <div className="overflow-x-auto">
          <RecordTable
            head={
              <>
                <Th>{t("product")}</Th>
                <Th right>{t("total")}</Th>
                <Th right>{t("delivered")}</Th>
                <Th right>{t("transferred")}</Th>
                <Th right>{t("pending")}</Th>
                <Th right>
                  <span className="sr-only">{t("correct")}</span>
                </Th>
              </>
            }
          >
            {packages.map((p) => (
              <tr key={p.id}>
                <Td>
                  <span className="font-medium">{p.productName}</span>
                  {p.sku && (
                    <span className="ml-1.5 text-muted-foreground">
                      · {p.sku}
                    </span>
                  )}
                </Td>
                <Td className="text-right tabular-nums">{p.totalSessions}</Td>
                <Td className="text-right tabular-nums">
                  {p.deliveredSessions}
                </Td>
                <Td className="text-right tabular-nums">
                  {p.transferredSessions}
                </Td>
                <Td className="text-right font-medium tabular-nums">
                  {p.remaining}
                </Td>
                <Td className="text-right">
                  {windowOpen && p.correctable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCorrecting(p)}
                    >
                      {t("correct")}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </RecordTable>
        </div>
      </Panel>

      <LegacyPackageCorrectDialog
        paquete={correcting}
        centroId={centerId}
        onClose={() => setCorrecting(null)}
        onDone={() => packagesRes.refresh()}
      />
    </>
  )
}
