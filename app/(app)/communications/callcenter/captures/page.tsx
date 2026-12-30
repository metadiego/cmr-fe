"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";

import { getMyCentros } from "@/lib/api/centers";
import { getAgentCaptures } from "@/lib/api/patient-portfolio";
import { listStaffByFunction, type PersonalEnAlcance } from "@/lib/api/personal";
import { quickRange } from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Panel, StatGrid, Stat, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { Field } from "@/components/kit/field";
import { ShellCrumb } from "@/components/shell-crumb";
import { CallcenterRangePicker, type CallcenterRangeKind } from "@/components/comunicaciones/callcenter/callcenter-range-picker";

function staffLabel(p: PersonalEnAlcance): string {
  return [p.name, p.lastName].filter(Boolean).join(" ").trim() || p.id;
}

// "Capturas de una operadora" (cmr-be #892, handoff-callcenter-marypili-y-capturas.md §3): the
// appointments an operator (today, only Marypili (IA)) booked, and the patients her first booking
// brought into a portfolio. Reuses the range picker built for the main dashboard (handoff: "el mismo
// componente"). `patients.read`, combined across centers.
export default function CallcenterCapturesPage() {
  const t = useTranslations("callcenterCaptures");
  const tCc = useTranslations("callcenter");
  const format = useFormatter();
  const router = useRouter();
  const { can, ready } = useCan();

  const { state: staffState } = useResource(() => listStaffByFunction("operator"), []);
  const staff = staffState.kind === "ok" ? staffState.data : [];
  // Default to Marypili (IA) once the operator list loads; an explicit pick overrides it.
  const marypili = staff.find((p) => staffLabel(p).toLowerCase().includes("marypili"));
  const defaultStaffId = staff.length > 0 ? (marypili ?? staff[0]).id : null;
  const [staffIdOverride, setStaffIdOverride] = React.useState<string | null>(null);
  const staffId = staffIdOverride ?? defaultStaffId;

  // The rows carry the center id only; the user's own centers give it a name.
  const { state: centersState } = useResource(() => getMyCentros(), []);
  const centerName = (id: string) =>
    (centersState.kind === "ok" ? centersState.data.find((c) => c.id === id)?.name : null) ?? "—";

  const today = React.useMemo(() => quickRange("today", new Date()), []);
  const [rangeKind, setRangeKind] = React.useState<CallcenterRangeKind>("today");
  const [customFrom, setCustomFrom] = React.useState(today.from);
  const [customTo, setCustomTo] = React.useState(today.to);
  const { from, to } = rangeKind === "custom" ? { from: customFrom, to: customTo } : quickRange(rangeKind, new Date());

  function pickRange(kind: CallcenterRangeKind) {
    if (kind === "custom" && rangeKind !== "custom") {
      setCustomFrom(from);
      setCustomTo(to);
    }
    setRangeKind(kind);
  }

  const key = `${staffId}|${from}|${to}`;
  const { state } = useResource(() => (staffId ? getAgentCaptures(staffId, from, to) : Promise.resolve(null)), [key]);

  if (ready && !can("patients.read")) {
    return <PageContainer className="text-center text-sm text-muted-foreground">{t("noPermission")}</PageContainer>;
  }

  return (
    <PageContainer>
      <ShellCrumb label={t("title")} parents={[{ label: tCc("title"), href: "/communications/callcenter" }]} />
      <PageHeader title={t("title")} description={t("help")} />

      <div className="flex flex-wrap items-end gap-4">
        <Field label={t("operatorLabel")} htmlFor="cc-cap-operator" className="w-64">
          {staff.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("operatorEmpty")}</p>
          ) : (
            <Select value={staffId ?? undefined} onValueChange={setStaffIdOverride}>
              <SelectTrigger id="cc-cap-operator" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <StaffSelectItems
                  items={staff}
                  value={(p) => p.id}
                  label={staffLabel}
                  current={{ value: staffId, label: staff.find((p) => p.id === staffId) ? staffLabel(staff.find((p) => p.id === staffId)!) : null }}
                />
              </SelectContent>
            </Select>
          )}
        </Field>
      </div>

      <CallcenterRangePicker
        kind={rangeKind}
        customFrom={customFrom}
        customTo={customTo}
        onPick={pickRange}
        onCustomFrom={setCustomFrom}
        onCustomTo={setCustomTo}
      />

      {state.kind === "loading" && <LoadingPanel rows={4} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" && state.data && (
        <>
          <StatGrid variant="cards" cols={4}>
            <Stat label={t("kpiAppointments")} value={state.data.totals.appointments} />
            <Stat label={t("kpiCapturedPatients")} value={state.data.totals.capturedPatients} tone="primary" />
            <Stat label={t("kpiNewPatients")} value={state.data.totals.newPatients} />
            <Stat label={t("kpiReassigned")} value={state.data.totals.reassigned} />
          </StatGrid>

          <Panel title={t("appointmentsTitle")}>
            {state.data.appointments.length === 0 ? (
              <EmptyState>{t("appointmentsEmpty")}</EmptyState>
            ) : (
              <RecordTable
                head={
                  <>
                    <Th>{t("colPatient")}</Th>
                    <Th>{t("colCenter")}</Th>
                    <Th>{t("colDate")}</Th>
                  </>
                }
              >
                {state.data.appointments.map((a) => (
                  <tr key={a.id}>
                    <Td>
                      <button type="button" className="text-left text-primary hover:underline" onClick={() => router.push(`/patients/${a.patientId}`)}>
                        {a.patientName}
                        {a.medicalRecordNumber ? ` #${a.medicalRecordNumber}` : ""}
                      </button>
                    </Td>
                    <Td>{centerName(a.centerId)}</Td>
                    <Td>{format.dateTime(new Date(a.date), "dayMonthYear")}</Td>
                  </tr>
                ))}
              </RecordTable>
            )}
          </Panel>

          <Panel title={t("capturedTitle")}>
            {state.data.capturedPatients.length === 0 ? (
              <EmptyState>{t("capturedEmpty")}</EmptyState>
            ) : (
              <RecordTable
                head={
                  <>
                    <Th>{t("colPatient")}</Th>
                    <Th>{t("colCapturedAt")}</Th>
                    <Th>{t("colNewPatient")}</Th>
                  </>
                }
              >
                {state.data.capturedPatients.map((p) => (
                  <tr key={`${p.patientId}|${p.capturedAt}`}>
                    <Td>
                      <button type="button" className="text-left text-primary hover:underline" onClick={() => router.push(`/patients/${p.patientId}`)}>
                        {p.patientName}
                        {p.medicalRecordNumber ? ` #${p.medicalRecordNumber}` : ""}
                      </button>
                      {p.reassigned && (
                        <span className="block text-xs text-muted-foreground">{t("currentOwner", { owner: p.currentOwnerName ?? "—" })}</span>
                      )}
                    </Td>
                    <Td>{format.dateTime(new Date(p.capturedAt), "dayMonthYear")}</Td>
                    <Td>{p.newPatient ? "✓" : "—"}</Td>
                  </tr>
                ))}
              </RecordTable>
            )}
          </Panel>
        </>
      )}
    </PageContainer>
  );
}
