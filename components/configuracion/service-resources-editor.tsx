"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import {
  listResources,
  getServiceResources,
  setServiceResources,
  getResourcesConfiguration,
  type Resource,
  type ServiceResourceLine,
} from "@/lib/api/resources";
import { getServicios, type Servicio } from "@/lib/api/servicios";
import { staffWarningOfLine, type ConfigurationRow, type StaffWarning } from "@/lib/resources/line-staff-warning";
import { SEAT_FUNCTIONS, effectiveSeatFunction, fromSeatChoice, toSeatChoice } from "@/lib/resources/seat-functions";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/kit/form-dialog";
import { useSubmit } from "@/components/kit/use-submit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// «Qué consume un servicio»: por cada servicio, qué recursos ocupa y cuánto. Es lo que hace que la agenda
// sepa a qué horas cabe. El PUT REEMPLAZA la lista entera. Handoff HANDOFF-FE-agenda-de-terapias (Pantalla 1).
export function ServiceResourcesEditor({ centroId, puedeEscribir }: { centroId?: string; puedeEscribir: boolean }) {
  const t = useTranslations("resources.consumo");
  const tRoot = useTranslations();
  const servRes = useResource<Servicio[]>(() => (centroId ? getServicios(centroId) : getServicios()), [centroId]);
  const recRes = useResource<Resource[]>(() => listResources(centroId), [centroId]);
  const servicios = servRes.state.kind === "ok" ? servRes.state.data : [];
  const recursos = (recRes.state.kind === "ok" ? recRes.state.data : []).filter((r) => r.active);
  // Read only for the staff warnings of the SAVED lines (handoff capacity-reads-functions §1.2); a failure
  // just means no warnings, the editor keeps working.
  const boardRes = useResource<ConfigurationRow[]>(() => getResourcesConfiguration(centroId).catch(() => []), [centroId]);
  const board = boardRes.state.kind === "ok" ? boardRes.state.data : [];

  const [serviceId, setServiceId] = React.useState<string>("");
  const [lines, setLines] = React.useState<ServiceResourceLine[]>([]);
  // Líneas del servicio elegido (useResource, no effect manual → sin setState síncrono en effect).
  const linesRes = useResource<ServiceResourceLine[]>(
    () => (serviceId ? getServiceResources(serviceId, centroId) : Promise.resolve([])),
    [serviceId, centroId],
  );
  const loading = serviceId !== "" && linesRes.state.kind === "loading";
  // Sembrar la copia editable al cargar / cambiar de servicio (ajustar-en-render, no en effect).
  const [seededFor, setSeededFor] = React.useState<string | null>(null);
  if (linesRes.state.kind === "ok" && seededFor !== serviceId) {
    setSeededFor(serviceId);
    setLines(linesRes.state.data);
  }

  const recName = (id: string) => recursos.find((r) => r.id === id)?.name ?? id;
  // Un recurso `staff` (pozo de un cargo, BE PR #518) no es un sitio: marcarlo en el selector para que
  // no se confunda con un cuarto o silla.
  const recLabel = (r: Resource) => (r.kind === "staff" ? `${r.name} ${t("staffSuffix")}` : r.name);
  // Una línea por recurso (UQ_service_resources_pair en el BE): repetirlo da 400
  // resources.lineRepeated y no reemplaza nada. No ofrecerlo ya evita el error en vez de solo mostrarlo.
  const usedElsewhere = (i: number) => new Set(lines.filter((_, idx) => idx !== i).map((l) => l.resourceId));
  function addLine() {
    const used = new Set(lines.map((l) => l.resourceId));
    const first = recursos.find((r) => !used.has(r.id))?.id ?? recursos[0]?.id ?? "";
    setLines((ls) => [...ls, { resourceId: first, minutes: 10, per: "session", blocking: true, staffFunction: null, patientsPerStaff: 1 }]);
  }
  // The line's effective function: the therapy's own, else the one it takes from the resource.
  const resourceFunction = (l: ServiceResourceLine) => recursos.find((r) => r.id === l.resourceId)?.staffFunction ?? null;
  const effStaff = (l: ServiceResourceLine) => effectiveSeatFunction(l.staffFunction, resourceFunction(l));
  // The null choice says what it means for THIS line: the resource's function, or nobody.
  const nullChoiceLabel = (l: ServiceResourceLine) => {
    const fromResource = resourceFunction(l);
    return fromResource ? t("staffInheritFrom", { function: tRoot(`functions.${fromResource}`) }) : t("noPerson");
  };
  function patch(i: number, p: Partial<ServiceResourceLine>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...p } : l)));
  }
  function remove(i: number) {
    setLines((ls) => ls.filter((_, idx) => idx !== i));
  }
  // The save button is only shown once a service is picked (see the render below).
  const { submitting, submit } = useSubmit(() => setServiceResources(serviceId, lines, centroId), {
    successMessage: t("saved"),
    onSuccess: () => boardRes.refresh(),
  });

  return (
    <section className="space-y-4">
      <div className="max-w-md">
        <Field label={t("pickService")}>
          <Select value={serviceId || undefined} onValueChange={setServiceId}>
            <SelectTrigger className="w-full"><SelectValue placeholder={t("pickServicePlaceholder")} /></SelectTrigger>
            <SelectContent>
              {servicios.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {!serviceId ? (
        <p className="rounded-md bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">{t("chooseFirst")}</p>
      ) : loading || seededFor !== serviceId ? (
        <p className="text-sm text-muted-foreground">{tRoot("common.loading")}</p>
      ) : linesRes.state.kind === "fail" ? (
        <p className="text-sm text-destructive">{linesRes.state.message}</p>
      ) : (
        <div className="space-y-3">
          {recursos.length === 0 && (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">{t("noResources")}</p>
          )}
          {lines.length === 0 ? (
            <p className="rounded-md bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">{t("noLines")}</p>
          ) : (
            <ul className="space-y-2">
              {lines.map((l, i) => (
                <li key={i} className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3 shadow-xs">
                  <div className="min-w-[12rem] flex-1">
                    <Field label={t("resource")}>
                      <Select value={l.resourceId || undefined} onValueChange={(v) => patch(i, { resourceId: v })} disabled={!puedeEscribir}>
                        <SelectTrigger className="w-full"><SelectValue placeholder={recName(l.resourceId)} /></SelectTrigger>
                        <SelectContent>
                          {recursos
                            .filter((r) => r.id === l.resourceId || !usedElsewhere(i).has(r.id))
                            .map((r) => <SelectItem key={r.id} value={r.id}>{recLabel(r)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <div className="w-24">
                    <Field label={t("minutes")}>
                      <Input type="number" min={0} value={l.minutes} onChange={(e) => patch(i, { minutes: Number(e.target.value) })} disabled={!puedeEscribir} />
                    </Field>
                  </div>
                  <div className="w-32">
                    <Field label={t("per")}>
                      <Select value={l.per} onValueChange={(v) => patch(i, { per: v as ServiceResourceLine["per"] })} disabled={!puedeEscribir}>
                        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="session">{t("perSession")}</SelectItem>
                          <SelectItem value="area">{t("perArea")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <div className="w-36">
                    <Field label={t("staffFunction")}>
                      <Select
                        value={toSeatChoice(l.staffFunction)}
                        onValueChange={(v) => patch(i, { staffFunction: fromSeatChoice(v) })}
                        disabled={!puedeEscribir}
                      >
                        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={toSeatChoice(null)}>{nullChoiceLabel(l)}</SelectItem>
                          {SEAT_FUNCTIONS.map((fn) => (
                            <SelectItem key={fn} value={fn}>{tRoot(`functions.${fn}`)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <div className="w-28">
                    <Field label={t("patientsPerStaff")}>
                      <Input
                        type="number"
                        min={1}
                        value={l.patientsPerStaff ?? 1}
                        onChange={(e) => patch(i, { patientsPerStaff: Math.max(1, Number(e.target.value) || 1) })}
                        disabled={!puedeEscribir}
                      />
                    </Field>
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <Switch checked={l.blocking} onCheckedChange={(v) => patch(i, { blocking: v })} disabled={!puedeEscribir} />
                    {t("blocking")}
                  </label>
                  {puedeEscribir && (
                    <Button variant="ghost" size="sm" className="pb-2 text-destructive" onClick={() => remove(i)}>{t("remove")}</Button>
                  )}
                  {/* Aviso «vale oro»: una terapia 1-a-1 con técnico resta puestos a las demás del mismo cargo (láser). */}
                  {effStaff(l) === "technician" && (l.patientsPerStaff ?? 1) <= 1 && (
                    <p className="w-full rounded-md border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs text-warning-foreground">
                      {t("laserWarning")}
                    </p>
                  )}
                  <LineStaffWarning warning={staffWarningOfLine(board, serviceId, l)} />
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">{t("everyLineHelp")}</p>
          <p className="text-xs text-muted-foreground">{t("perHelp")} · {t("blockingHelp")} · {t("patientsPerStaffHelp")}</p>
          {puedeEscribir && (
            <div className="flex items-center justify-between">
              <Button variant="outline" size="sm" onClick={addLine} disabled={recursos.length === 0}>{t("addLine")}</Button>
              <Button size="sm" onClick={() => submit()} disabled={submitting}>{submitting ? tRoot("common.saving") : tRoot("common.save")}</Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// Why a saved line has no staff ceiling (nobody can attend it here), with the screen where it gets fixed:
// the function catalog, or the staff (their functions and agenda). Text by the BE's `labelKey`.
function LineStaffWarning({ warning }: { warning: StaffWarning | null }) {
  const tRoot = useTranslations();
  const t = useTranslations("resources.consumo");
  if (!warning) return null;
  const noFunction = warning.labelKey === "resources.noFunctionForService";
  return (
    <p role="status" className="w-full rounded-md border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs text-warning-foreground">
      {tRoot.has(warning.labelKey) ? tRoot(warning.labelKey) : warning.code}{" "}
      <Link
        href={noFunction ? "/configuration/functions" : "/configuration/staff"}
        className="font-medium whitespace-nowrap underline underline-offset-2"
      >
        {noFunction ? t("openFunctions") : t("openStaff")}
      </Link>
    </p>
  );
}
