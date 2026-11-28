"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import {
  listDoctorMappings,
  createDoctorMapping,
  updateDoctorMapping,
  deleteDoctorMapping,
  listAgentMappings,
  createAgentMapping,
  updateAgentMapping,
  deleteAgentMapping,
  type DoctorMapping,
  type AgentMapping,
} from "@/lib/api/scheduling-bridge";
import { listStaffByFunction, type Personal } from "@/lib/api/personal";
import type { StaffFunction } from "@/lib/pickers/staff-functions";
import { BOOKER_FUNCTIONS } from "@/lib/pacientes/portfolio-owner";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { useResource } from "@/hooks/use-resource";
import { missingFields } from "@/lib/forms/missing";
import { MetaCrud } from "@/components/configuracion/meta-crud";
import { Field } from "@/components/kit/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function staffName(p: Personal): string {
  return [p.name, p.lastName].filter(Boolean).join(" ");
}

const NO_STAFF: Personal[] = [];

// GLOBAL roster of one context: the mappings are the same for every center (one booking office), so the
// mapped person may be from any center. Whoever holds the function in EVERY visible center (plus the
// session's own, centroId undefined), deduplicated by id; `allSettled` so a center answering 403 does not
// sink the roster. No center means no «here / others» sections, so the mark is dropped and the list goes
// by name. Handoff personal-el-centro-se-enciende-y-el-callcenter-es-uno; functions: owner 28-nov-2026.
async function fetchRoster(fn: StaffFunction | readonly StaffFunction[], centerIds: string[]): Promise<Personal[]> {
  const grupos = await Promise.allSettled([undefined, ...centerIds].map((id) => listStaffByFunction(fn, id)));
  const byId = new Map<string, Personal>();
  for (const g of grupos) if (g.status === "fulfilled") for (const p of g.value) byId.set(p.id, { ...p, worksHere: undefined } as Personal);
  return [...byId.values()].sort((a, b) => staffName(a).localeCompare(staffName(b)));
}

// Fetched ONCE per table (not per row) and shared by the column display + the
// add/edit dialog's picker, to avoid an N+1 fetch across mapping rows.
function useStaffRoster(fn: StaffFunction | readonly StaffFunction[], centerIds: string[]) {
  const key = centerIds.join(",");
  const { state } = useResource(() => fetchRoster(fn, centerIds), [key]);
  const staff = state.kind === "ok" ? state.data : NO_STAFF;
  const byId = React.useMemo(() => new Map(staff.map((p) => [p.id, p])), [staff]);
  return { staff, byId };
}

// A row was never touched since the automatic seed if it has no edit history —
// the API doesn't carry an explicit "provisional" flag (handoff gap), so this
// is an inferred heuristic, not a BE-guaranteed signal.
function looksUnedited(row: { createdAt: string; updatedAt: string }): boolean {
  return row.createdAt === row.updatedAt;
}

// Los mapeos son GLOBALES (una sola oficina de citas para todos los centros): sin selector de centro y sin
// centroId en las llamadas. `centerIds` es solo para armar el roster de personal de todos los centros.
export function DoctorMappingsTable({ centerIds, puedeEscribir }: { centerIds: string[]; puedeEscribir: boolean }) {
  const t = useTranslations("schedulingBridge.doctorMappings");
  const { staff, byId } = useStaffRoster("doctor", centerIds);

  return (
    <MetaCrud<DoctorMapping>
      title={t("title")}
      addLabel={t("add")}
      load={() => listDoctorMappings()}
      getRowKey={(r) => r.id}
      initialDraft={{ externalName: "", staffId: "" }}
      toDraft={(r) => ({ externalName: r.externalName, staffId: r.staffId })}
      missing={(d) => missingFields([[t("externalName"), !!(d.externalName as string)?.trim()], [t("doctor"), !!d.staffId]])}
      create={(d) => createDoctorMapping({ externalName: (d.externalName as string).trim(), staffId: d.staffId as string })}
      update={(id, d) => updateDoctorMapping(id, { externalName: (d.externalName as string).trim(), staffId: d.staffId as string })}
      remove={puedeEscribir ? (id) => deleteDoctorMapping(id) : undefined}
      readOnly={!puedeEscribir}
      columns={[
        { key: "externalName", header: t("externalName"), cell: (r) => <span className="font-mono text-sm">{r.externalName}</span> },
        { key: "staff", header: t("doctor"), cell: (r) => <span className="text-sm">{byId.get(r.staffId) ? staffName(byId.get(r.staffId)!) : r.staffId}</span> },
      ]}
      fields={(draft, patch) => (
        <>
          <Field label={t("externalName")} htmlFor="doctor-mapping-name" required>
            <Input id="doctor-mapping-name" value={(draft.externalName as string) ?? ""} onChange={(e) => patch({ externalName: e.target.value })} />
          </Field>
          <Field label={t("doctor")} htmlFor="doctor-mapping-staff" required>
            <Select value={(draft.staffId as string) ?? ""} onValueChange={(id) => patch({ staffId: id })}>
              <SelectTrigger id="doctor-mapping-staff" className="w-full"><SelectValue placeholder={t("selectDoctor")} /></SelectTrigger>
              <SelectContent>
                <StaffSelectItems items={staff} value={(p) => p.id} label={staffName} />
              </SelectContent>
            </Select>
          </Field>
        </>
      )}
    />
  );
}

export function AgentMappingsTable({ centerIds, puedeEscribir }: { centerIds: string[]; puedeEscribir: boolean }) {
  const t = useTranslations("schedulingBridge.agentMappings");
  // The bridge's agents are the people who book: front desk and operators (as «Agendada por», owner 28-nov-2026).
  const { staff, byId } = useStaffRoster(BOOKER_FUNCTIONS, centerIds);

  return (
    <MetaCrud<AgentMapping>
      title={t("title")}
      addLabel={t("add")}
      load={() => listAgentMappings()}
      getRowKey={(r) => r.id}
      initialDraft={{ externalCode: "", staffId: "" }}
      toDraft={(r) => ({ externalCode: r.externalCode, staffId: r.staffId })}
      missing={(d) => missingFields([[t("externalCode"), !!(d.externalCode as string)?.trim()], [t("agent"), !!d.staffId]])}
      create={(d) => createAgentMapping({ externalCode: (d.externalCode as string).trim().toUpperCase(), staffId: d.staffId as string })}
      update={(id, d) => updateAgentMapping(id, { externalCode: (d.externalCode as string).trim().toUpperCase(), staffId: d.staffId as string })}
      remove={puedeEscribir ? (id) => deleteAgentMapping(id) : undefined}
      readOnly={!puedeEscribir}
      columns={[
        {
          key: "externalCode",
          header: t("externalCode"),
          cell: (r) => (
            <span className="flex items-center gap-2">
              <span className="font-mono text-sm">{r.externalCode}</span>
              {looksUnedited(r) && <Badge variant="warning">{t("provisional")}</Badge>}
            </span>
          ),
        },
        { key: "staff", header: t("agent"), cell: (r) => <span className="text-sm">{byId.get(r.staffId) ? staffName(byId.get(r.staffId)!) : r.staffId}</span> },
      ]}
      fields={(draft, patch) => (
        <>
          <Field label={t("externalCode")} htmlFor="agent-mapping-code" required>
            <Input
              id="agent-mapping-code"
              value={(draft.externalCode as string) ?? ""}
              onChange={(e) => patch({ externalCode: e.target.value })}
              className="font-mono uppercase"
              maxLength={2}
            />
          </Field>
          <Field label={t("agent")} htmlFor="agent-mapping-staff" required>
            <Select value={(draft.staffId as string) ?? ""} onValueChange={(id) => patch({ staffId: id })}>
              <SelectTrigger id="agent-mapping-staff" className="w-full"><SelectValue placeholder={t("selectAgent")} /></SelectTrigger>
              <SelectContent>
                <StaffSelectItems items={staff} value={(p) => p.id} label={staffName} />
              </SelectContent>
            </Select>
          </Field>
        </>
      )}
    />
  );
}
