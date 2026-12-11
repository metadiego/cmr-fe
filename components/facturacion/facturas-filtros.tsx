"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { buscarPaciente, type PacienteBusqueda } from "@/lib/api/facturas";
import { listPersonalAll, listStaffByFunction, type PersonalEnAlcance } from "@/lib/api/personal";
import { listMedios, type MedioFacturacion } from "@/lib/api/facturacion-config";
import { useResource } from "@/hooks/use-resource";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StaffSelectItems } from "@/components/kit/staff-options";

const ALL = "__all__";

/** A filter's own selection isn't a saved record field, but still needs its name shown even once the
 *  loaded roster no longer carries it (narrowed centers) — same `current` contract as a record picker. */
function currentFor(id: string, items: readonly PersonalEnAlcance[]): { value: string; label: string } | null {
  return id ? { value: id, label: items.find((s) => s.id === id)?.name ?? id } : null;
}

export type FacturasFiltrosValue = {
  userId: string;
  patient: { id: string; name: string } | null;
  record: string;
  doctorId: string;
  sourceId: string;
};

function patientLabel(p: PacienteBusqueda): string {
  return p.displayName ?? [p.lastName, p.firstName].filter(Boolean).join(", ");
}

// Handoff filtros-de-facturas (owner, 11-dic-2026): usuario/paciente/récord/médico/referido, en la
// misma barra que estado y fecha (ya en facturas-list-view.tsx), combinables entre sí.
export function FacturasFiltros({
  clinicIds,
  value,
  onChange,
}: {
  clinicIds: string[];
  value: FacturasFiltrosValue;
  onChange: (patch: Partial<FacturasFiltrosValue>) => void;
}) {
  const t = useTranslations("facturacionList.filtros");
  const clinicsKey = clinicIds.join(",");

  // «Usuario»: quien creó o cobró la factura — CUALQUIER personal, no un rol (como el filtro «quién
  // cambió» de change-log-screen.tsx: exención RAW_STAFF_READ en lib/pickers/staff-pickers-scan.test.ts).
  const staffRes = useResource(() => listPersonalAll({}, clinicIds), [clinicsKey]);
  const staff: PersonalEnAlcance[] = staffRes.state.kind === "ok" ? staffRes.state.data : [];

  // «Médico»: por función, como cualquier picker de médicos (listStaffByFunction).
  const doctorsRes = useResource(() => listStaffByFunction("doctor", clinicIds), [clinicsKey]);
  const doctors: PersonalEnAlcance[] = doctorsRes.state.kind === "ok" ? doctorsRes.state.data : [];

  // «Referido»: catálogo de medios, por centro (lib/api/facturacion-config.ts); se unen y deduplican
  // los de cada centro visible — igual que las opciones de columna más abajo en facturas-list-view.tsx.
  const mediosRes = useResource(async () => {
    if (clinicIds.length === 0) return [];
    const lists = await Promise.all(clinicIds.map((c) => listMedios(c)));
    const byId = new Map<string, MedioFacturacion>();
    for (const list of lists) for (const m of list) byId.set(m.id, m);
    return [...byId.values()];
  }, [clinicsKey]);
  const medios = mediosRes.state.kind === "ok" ? mediosRes.state.data : [];

  const [q, setQ] = React.useState("");
  const [found, setFound] = React.useState<PacienteBusqueda[]>([]);
  React.useEffect(() => {
    if (q.trim().length < 2) return;
    let alive = true;
    const id = setTimeout(() => buscarPaciente(q.trim()).then((r) => alive && setFound(r.slice(0, 8))).catch(() => {}), 250);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [q]);

  return (
    <>
      <Select value={value.userId || ALL} onValueChange={(v) => onChange({ userId: v === ALL ? "" : v })}>
        <SelectTrigger size="sm" className="h-8 w-[160px]"><SelectValue placeholder={t("user")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("allUsers")}</SelectItem>
          <StaffSelectItems items={staff} value={(s) => s.id} label={(s) => s.name} afterOtherItems current={currentFor(value.userId, staff)} />
        </SelectContent>
      </Select>

      <Select value={value.doctorId || ALL} onValueChange={(v) => onChange({ doctorId: v === ALL ? "" : v })}>
        <SelectTrigger size="sm" className="h-8 w-[160px]"><SelectValue placeholder={t("doctor")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("allDoctors")}</SelectItem>
          <StaffSelectItems items={doctors} value={(s) => s.id} label={(s) => s.name} afterOtherItems current={currentFor(value.doctorId, doctors)} />
        </SelectContent>
      </Select>

      <Select value={value.sourceId || ALL} onValueChange={(v) => onChange({ sourceId: v === ALL ? "" : v })}>
        <SelectTrigger size="sm" className="h-8 w-[160px]"><SelectValue placeholder={t("source")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("allSources")}</SelectItem>
          {medios.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
        </SelectContent>
      </Select>

      <Input
        value={value.record}
        onChange={(e) => onChange({ record: e.target.value })}
        placeholder={t("record")}
        className="h-8 w-[110px]"
      />

      <div className="relative">
        {value.patient ? (
          <div className="flex h-8 items-center gap-2 rounded-md border bg-card px-2 text-sm shadow-xs">
            {value.patient.name}
            <Button size="sm" variant="ghost" className="h-6 px-1" onClick={() => onChange({ patient: null })}>
              ×
            </Button>
          </div>
        ) : (
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("patient")} className="h-8 w-[180px]" />
        )}
        {!value.patient && q.trim().length >= 2 && found.length > 0 && (
          <ul className="absolute top-full z-20 mt-1 w-[280px] rounded-md border bg-popover p-1 text-sm text-foreground shadow-md">
            {found.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="w-full rounded px-2 py-1 text-left hover:bg-muted"
                  onClick={() => {
                    onChange({ patient: { id: p.id, name: patientLabel(p) } });
                    setQ("");
                    setFound([]);
                  }}
                >
                  {patientLabel(p)}
                  {p.medicalRecordNumber && <span className="ml-2 text-xs text-muted-foreground">#{p.medicalRecordNumber}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
