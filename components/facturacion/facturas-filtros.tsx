"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { buscarPaciente, type PacienteBusqueda } from "@/lib/api/facturas";
import type { FacturaFilterOption, FacturasFilterOptions } from "@/lib/api/facturas-listas";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "__all__";

function optionLabel(o: FacturaFilterOption): string {
  return `${o.name ?? "—"} (${o.invoices})`;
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
// misma barra que estado y fecha (ya en facturas-list-view.tsx), combinables entre sí. Handoff
// filtros-solo-con-lo-que-hay (cmr-be #881, owner 11-dic-2026): usuario/médico/referido ya no listan
// TODO el personal/catálogo — el padre trae solo quienes tienen facturas en este rango, con su conteo
// (options null mientras carga); si la selección actual no está en las opciones nuevas (cambio de
// pestaña o de fecha), el padre la limpia, no esta vista.
export function FacturasFiltros({
  options,
  value,
  onChange,
}: {
  options: FacturasFilterOptions | null;
  value: FacturasFiltrosValue;
  onChange: (patch: Partial<FacturasFiltrosValue>) => void;
}) {
  const t = useTranslations("facturacionList.filtros");
  const users = options?.users ?? [];
  const doctorOptions = options?.doctors ?? [];
  const sources = options?.sources ?? [];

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
        <SelectTrigger size="sm" className="h-8 w-[180px]"><SelectValue placeholder={t("user")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("allUsers")}</SelectItem>
          {users.map((u) => <SelectItem key={u.id} value={u.id}>{optionLabel(u)}</SelectItem>)}
        </SelectContent>
      </Select>

      <Select value={value.doctorId || ALL} onValueChange={(v) => onChange({ doctorId: v === ALL ? "" : v })}>
        <SelectTrigger size="sm" className="h-8 w-[180px]"><SelectValue placeholder={t("doctor")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("allDoctors")}</SelectItem>
          {doctorOptions.map((d) => <SelectItem key={d.id} value={d.id}>{optionLabel(d)}</SelectItem>)}
        </SelectContent>
      </Select>

      <Select value={value.sourceId || ALL} onValueChange={(v) => onChange({ sourceId: v === ALL ? "" : v })}>
        <SelectTrigger size="sm" className="h-8 w-[180px]"><SelectValue placeholder={t("source")} /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("allSources")}</SelectItem>
          {sources.map((s) => <SelectItem key={s.id} value={s.id}>{optionLabel(s)}</SelectItem>)}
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
