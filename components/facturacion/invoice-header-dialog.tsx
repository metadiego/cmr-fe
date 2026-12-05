"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { editarCabeceraFactura, type EditarCabeceraPayload, type FacturaConItems } from "@/lib/api/facturas";
import { listMedios, type MedioFacturacion } from "@/lib/api/facturacion-config";
import { listStaffByFunction, type PersonalEnAlcance } from "@/lib/api/personal";
import { patientDoctorOption } from "@/lib/medicos/patient-doctor-option";
import { useResource } from "@/hooks/use-resource";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { ControlSkeleton } from "@/components/kit/skeletons";
import { FormDialog, Field } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";

// Extracted from app/(app)/billing/invoices/[id]/page.tsx (its line ceiling only goes down).

// Editar la CABECERA de un borrador sin descartar (médico / referido / tercero) → PUT /facturas/:id/cabecera.
// Reusa los mismos catálogos que el alta (the doctors by function / listMedios). El paciente se cambia aparte (tiene buscador).
// Every field is optional (empty = clear it), so nothing is ever missing.
const NONE = "__none__";
export function InvoiceHeaderDialog({
  open,
  onOpenChange,
  centro,
  factura,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  centro?: string;
  factura: FacturaConItems;
  onSaved: () => void | Promise<void>;
}) {
  const t = useTranslations("facturacion");
  const f = factura as unknown as {
    doctorId?: string | null; sourceId?: string | null; doctor?: { id?: string; name?: string } | null;
    doctorClinicId?: string | null; doctorClinicName?: string | null;
    billToName?: string | null; billToDocumentId?: string | null; billToType?: string | null;
  };
  const medicosRes = useResource<PersonalEnAlcance[]>(() => listStaffByFunction("doctor", centro), [centro]);
  const mediosRes = useResource<MedioFacturacion[]>(() => listMedios(centro), [centro]);
  const medicos = medicosRes.state.kind === "ok" ? medicosRes.state.data : [];
  const medios = mediosRes.state.kind === "ok" ? mediosRes.state.data : [];
  // The invoice's doctor shows even when no longer among the center's active doctors (handoff
  // facturacion-general-medico-del-paciente). The invoice carries the doctor's center at its root.
  const doctorExtra = patientDoctorOption(
    medicos.map((m) => m.id),
    f.doctorId
      ? { doctorId: f.doctorId, doctorName: f.doctor?.name, doctorClinicId: f.doctorClinicId, doctorClinicName: f.doctorClinicName }
      : null,
    centro,
  );

  // Sembrado con los valores actuales de la factura (el padre remonta por `key` al abrir → initializer fresco).
  const [medicoId, setMedicoId] = React.useState<string>(f.doctorId ?? NONE);
  const [medioId, setMedioId] = React.useState<string>(f.sourceId ?? NONE);
  const [terceroNombre, setTerceroNombre] = React.useState(f.billToName ?? "");
  const [terceroDoc, setTerceroDoc] = React.useState(f.billToDocumentId ?? "");
  const [terceroTipo, setTerceroTipo] = React.useState<"persona" | "empresa">(f.billToType === "empresa" ? "empresa" : "persona");

  const { submitting, submit } = useSubmit(async () => {
    const nombre = terceroNombre.trim();
    // ausente = no aplica; aquí somos autoritativos: null = limpiar cuando el campo va vacío.
    const payload: EditarCabeceraPayload = {
      doctorId: medicoId === NONE ? null : medicoId,
      sourceId: medioId === NONE ? null : medioId,
      billToName: nombre || null,
      billToDocumentId: nombre ? (terceroDoc.trim() || null) : null,
      billToType: nombre ? terceroTipo : null,
    };
    await editarCabeceraFactura(String(factura.id), payload, centro);
    await onSaved();
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={t("editarCabeceraTitle")}
      onSubmit={() => submit()}
      submitting={submitting}
    >
      <Field label={t("medico")} htmlFor="invoice-header-doctor">
        {medicosRes.state.kind === "loading" ? <ControlSkeleton /> : (
        <Select value={medicoId} onValueChange={setMedicoId}>
          <SelectTrigger id="invoice-header-doctor"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t("sinMedico")}</SelectItem>
            <StaffSelectItems
              items={medicos}
              value={(m) => m.id}
              label={(m) => m.name}
              afterOtherItems
              current={
                doctorExtra && {
                  value: doctorExtra.id,
                  label: (
                    <>
                      {doctorExtra.name}
                      <Badge variant="warning" className="ml-2">
                        {doctorExtra.mark.kind === "retired"
                          ? t("general.doctorRetired")
                          : doctorExtra.mark.kind === "otherCenter" && doctorExtra.mark.center
                            ? doctorExtra.mark.center
                            : t("general.doctorNotListed")}
                      </Badge>
                    </>
                  ),
                }
              }
            />
          </SelectContent>
        </Select>
        )}
      </Field>
      <Field label={t("referido")} htmlFor="invoice-header-source">
        {mediosRes.state.kind === "loading" ? <ControlSkeleton /> : (
        <Select value={medioId} onValueChange={setMedioId}>
          <SelectTrigger id="invoice-header-source"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{t("sinReferido")}</SelectItem>
            {medios.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
          </SelectContent>
        </Select>
        )}
      </Field>
      <Field label={t("tercero")} htmlFor="invoice-header-bill-to" className="space-y-2 rounded-lg border p-3">
        <Input id="invoice-header-bill-to" value={terceroNombre} onChange={(e) => setTerceroNombre(e.target.value)} placeholder={t("terceroNombre")} />
        {terceroNombre.trim() && (
          <div className="flex gap-2">
            <Input value={terceroDoc} onChange={(e) => setTerceroDoc(e.target.value)} placeholder={t("terceroDoc")} aria-label={t("terceroDoc")} className="flex-1" />
            <Select value={terceroTipo} onValueChange={(v) => setTerceroTipo(v as "persona" | "empresa")}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="persona">{t("terceroPersona")}</SelectItem>
                <SelectItem value="empresa">{t("terceroEmpresa")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </Field>
    </FormDialog>
  );
}
