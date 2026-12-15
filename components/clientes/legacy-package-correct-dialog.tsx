"use client"

import { useTranslations } from "next-intl"

import {
  correctLegacyPackage,
  type LegacyPackage,
} from "@/lib/api/legacy-packages"
import {
  closePackageForm,
  legacyPackageCorrectionInvalid,
  legacyPackageCorrectionMissing,
  legacyPackageCorrectionPayload,
  pendingPreview,
} from "@/lib/patients/legacy-package-correction"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { FormDialog, Field } from "@/components/kit/form-dialog"
import { useDialogForm } from "@/components/kit/use-dialog-form"
import { useSubmit } from "@/components/kit/use-submit"

// "Corregir" on a legacy package (handoff correccion-paquetes-del-legado, cmr-be PR #740, 28-nov-2026;
// «Transferidas» from cmr-be #807, docs/specs/corregir-paquetes-del-legado-desde-la-ficha.md): total,
// delivered and transferred start prefilled with the package's own numbers, the sessions that would stay
// pending update live, a reason is mandatory, and PATCH only sends the field(s) that actually moved
// (lib/patients/legacy-package-correction.ts).
export function LegacyPackageCorrectDialog({
  paquete,
  centroId,
  onClose,
  onDone,
}: {
  paquete: LegacyPackage | null // null = closed (dialog controlled by the parent)
  centroId?: string
  onClose: () => void
  onDone: () => void
}) {
  const t = useTranslations("legacyPackages")
  const tRoot = useTranslations()
  const fieldLabel = {
    total: t("total"),
    delivered: t("delivered"),
    transferred: t("transferred"),
    reason: t("reason"),
  } as const

  const [form, setForm] = useDialogForm(
    () => ({
      totalSessions: paquete ? String(paquete.totalSessions) : "",
      deliveredSessions: paquete ? String(paquete.deliveredSessions) : "",
      transferredSessions: paquete ? String(paquete.transferredSessions) : "",
      motivo: "",
    }),
    paquete != null,
    paquete?.id ?? null
  )

  const missing = legacyPackageCorrectionMissing(form).map((f) => fieldLabel[f])
  const invalid = legacyPackageCorrectionInvalid(form)
  const reason =
    invalid === "deliveredOverTotal"
      ? t("invalidDeliveredOverTotal")
      : invalid === "negative"
        ? t("invalidNegative")
        : invalid === "notInteger"
          ? t("invalidNotInteger")
          : null

  const { submitting, submit } = useSubmit(
    async () => {
      if (!paquete) throw new Error(t("correct"))
      const payload = legacyPackageCorrectionPayload(form, paquete)
      await correctLegacyPackage(paquete.id, payload, centroId)
    },
    {
      successMessage: t("correctDone"),
      onSuccess: () => {
        onClose()
        onDone()
      },
    }
  )

  return (
    <FormDialog
      open={paquete != null}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={t("correct")}
      description={paquete?.productName ?? ""}
      onSubmit={() => submit()}
      submitLabel={tRoot("common.save")}
      submitting={submitting}
      missing={missing}
      reason={reason}
      blocked={invalid != null}
    >
      {paquete && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Field
              label={t("total")}
              htmlFor="legacy-pkg-total"
              required
              className="space-y-1"
            >
              <Input
                id="legacy-pkg-total"
                type="number"
                min={0}
                value={form.totalSessions}
                onChange={(e) =>
                  setForm((s) => ({ ...s, totalSessions: e.target.value }))
                }
              />
            </Field>
            <Field
              label={t("delivered")}
              htmlFor="legacy-pkg-delivered"
              required
              className="space-y-1"
            >
              <Input
                id="legacy-pkg-delivered"
                type="number"
                min={0}
                value={form.deliveredSessions}
                onChange={(e) =>
                  setForm((s) => ({ ...s, deliveredSessions: e.target.value }))
                }
              />
            </Field>
            <Field
              label={t("transferred")}
              htmlFor="legacy-pkg-transferred"
              required
              className="space-y-1"
            >
              <Input
                id="legacy-pkg-transferred"
                type="number"
                min={0}
                value={form.transferredSessions}
                onChange={(e) =>
                  setForm((s) => ({
                    ...s,
                    transferredSessions: e.target.value,
                  }))
                }
              />
            </Field>
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            {t("pendingAfter", {
              n: pendingPreview(form, paquete.refundedSessions) ?? "—",
            })}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setForm(closePackageForm(form, paquete.refundedSessions))
            }
          >
            {t("closePackage")}
          </Button>
          <Field
            label={t("reason")}
            htmlFor="legacy-pkg-reason"
            required
            className="space-y-1"
          >
            <Textarea
              id="legacy-pkg-reason"
              value={form.motivo}
              onChange={(e) =>
                setForm((s) => ({ ...s, motivo: e.target.value }))
              }
              placeholder={t("reasonPlaceholder")}
              rows={2}
            />
          </Field>
        </>
      )}
    </FormDialog>
  )
}
