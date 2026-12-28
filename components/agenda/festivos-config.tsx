"use client";

import * as React from "react";
import { useTranslations, useFormatter } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { getMyCentros, type Centro } from "@/lib/api/centers";
import {
  getFestivos,
  createFestivo,
  updateFestivo,
  deleteFestivo,
  type Festivo,
} from "@/lib/api/festivos";
import { type Scope } from "@/lib/api/cupos";
import {
  holidayFormTypeToRule,
  holidayRuleBadge,
  resolveCalculatedHolidayDate,
  type HolidayFormType,
} from "@/lib/agenda/holiday-rules";
import { SWITCHBOARD_WEEK_DAYS, switchboardMonthDate, switchboardWeekdayDate } from "@/lib/comunicaciones/switchboard";
import { getActiveCentro } from "@/lib/tenant";
import { toastError } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel, RecordTable, Th, Td, EmptyState, LoadingPanel } from "@/components/kit/panel";
import { Field } from "@/components/kit/field";

const GLOBAL = "__global__";
const SCOPE_KEY = "cmr_agenda_config_scope"; // shared with cupos config
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const ORDINALS = [1, 2, 3, 4, 5] as const;

function defaultCentro(centros: Centro[]): string {
  if (centros.length === 0) return "";
  const active = getActiveCentro();
  return active && centros.some((c) => c.id === active) ? active : centros[0].id;
}

// Holiday CRUD for Citas Médicas. Per center or global (needs citas.config.global). `bloqueaAgenda`
// toggles whether the day closes scheduling. cmr-be PR #988: a holiday that moves every year (Good
// Friday, Thanksgiving) carries a RULE (lib/agenda/holiday-rules.ts) instead of one row per year.
export function FestivosConfig({ year }: { year: number }) {
  const tAgenda = useTranslations("agenda");
  const t = useTranslations("agenda.festivos");
  const tAvail = useTranslations("availability.holidays");
  const tc = useTranslations("common");
  const tRoot = useTranslations();
  const format = useFormatter();
  const { can } = useCan();
  const canGlobal = can("citas.config.global");

  const centrosRes = useResource<Centro[]>(() => getMyCentros());
  const centros = centrosRes.state.kind === "ok" ? centrosRes.state.data : [];

  const [picked, setPicked] = React.useState<string | null>(null);
  const [restored, setRestored] = React.useState(false);
  if (!restored && typeof window !== "undefined") {
    setRestored(true);
    const saved = window.localStorage.getItem(SCOPE_KEY);
    if (saved) setPicked(saved);
  }
  function pickScope(v: string) {
    setPicked(v);
    if (typeof window !== "undefined") window.localStorage.setItem(SCOPE_KEY, v);
  }
  const scopeSel = picked ?? defaultCentro(centros);
  const scope: Scope = scopeSel === GLOBAL ? "global" : "centro";
  const centroId = scope === "global" ? undefined : scopeSel;

  const festivosRes = useResource<Festivo[]>(
    () =>
      scope === "global" || centroId
        ? getFestivos({ anio: year, scope, centroId })
        : Promise.resolve([]),
    [scope, centroId, year],
  );
  const festivos = (festivosRes.state.kind === "ok" ? festivosRes.state.data : [])
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  // A centre scope with no id yet means the centre list is still loading (the fetcher resolves [] for
  // it): that counts as loading, never as "no holidays".
  const loading =
    festivosRes.state.kind === "loading" ||
    (scope === "centro" && !centroId && centrosRes.state.kind === "loading");

  // New-holiday form.
  const [formType, setFormType] = React.useState<HolidayFormType>("date");
  const [fecha, setFecha] = React.useState("");
  const [nombre, setNombre] = React.useState("");
  const [bloquea, setBloquea] = React.useState(true);
  const [easterOffset, setEasterOffset] = React.useState("-2");
  const [ruleMonth, setRuleMonth] = React.useState("11");
  const [ruleWeekday, setRuleWeekday] = React.useState("4");
  const [ruleNth, setRuleNth] = React.useState("4");
  const [busy, setBusy] = React.useState(false);

  const easterOffsetNum = Number(easterOffset);
  const canSubmit =
    !!nombre.trim() &&
    (formType === "date" || formType === "once"
      ? !!fecha
      : formType === "easter"
        ? Number.isFinite(easterOffsetNum) && easterOffsetNum >= -70 && easterOffsetNum <= 70
        : !!ruleMonth && !!ruleWeekday && !!ruleNth);

  function resetForm() {
    setFecha("");
    setNombre("");
    setBloquea(true);
    setEasterOffset("-2");
    setRuleMonth("11");
    setRuleWeekday("4");
    setRuleNth("4");
  }

  async function add() {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const { rule, recursAnnually } = holidayFormTypeToRule(formType);
      const input =
        formType === "date" || formType === "once"
          ? { date: fecha, rule, recursAnnually }
          : formType === "easter"
            ? { rule, recursAnnually, easterOffsetDays: easterOffsetNum }
            : { rule, recursAnnually, ruleMonth: Number(ruleMonth), ruleWeekday: Number(ruleWeekday), ruleNth: Number(ruleNth) };
      await createFestivo({ ...input, name: nombre.trim(), blocksSchedule: bloquea, scope }, centroId);
      toast.success(t("added"));
      setFormType("date");
      resetForm();
      festivosRes.refresh();
    } catch (err) {
      toastError(err, tRoot);
    } finally {
      setBusy(false);
    }
  }

  async function toggleBloquea(f: Festivo) {
    try {
      await updateFestivo(f.id, { blocksSchedule: !f.blocksSchedule, scope }, centroId);
      festivosRes.refresh();
    } catch (err) {
      toastError(err, tRoot);
    }
  }

  async function remove(f: Festivo) {
    try {
      await deleteFestivo(f.id, { scope, centroId });
      festivosRes.refresh();
    } catch (err) {
      toastError(err, tRoot);
    }
  }

  function ordinalLabel(nth: number): string {
    return nth === -1 ? t("ordinal.last") : t(`ordinal.${nth}`);
  }

  function ruleBadgeLabel(f: Festivo): string {
    const badge = holidayRuleBadge(f);
    if (badge.kind === "easter") {
      return t("ruleBadgeEaster", { offset: badge.offsetDays > 0 ? `+${badge.offsetDays}` : String(badge.offsetDays) });
    }
    if (badge.kind === "nth_weekday") {
      const weekdayName = format.dateTime(switchboardWeekdayDate(SWITCHBOARD_WEEK_DAYS[badge.weekday - 1]), "weekdayLong");
      const monthName = format.dateTime(switchboardMonthDate(badge.month), "monthLong");
      return t("ruleBadgeNthWeekday", { nth: ordinalLabel(badge.nth), weekday: weekdayName, month: monthName });
    }
    return badge.kind === "recurring" ? t("recurring") : "";
  }

  // This year / next year, for the calculated types only — a fixed date has nothing to compute.
  const preview =
    formType === "easter" || formType === "nth_weekday"
      ? [year, year + 1].map((y) => {
          const resolved = resolveCalculatedHolidayDate(
            formType === "easter"
              ? { rule: "easter", easterOffsetDays: easterOffsetNum }
              : { rule: "nth_weekday", ruleMonth: Number(ruleMonth), ruleWeekday: Number(ruleWeekday), ruleNth: Number(ruleNth) },
            y,
          );
          return { year: y, resolved };
        })
      : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">{tAgenda("cupos.center")}</span>
        <Select value={scopeSel} onValueChange={pickScope}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            {centros.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
            {canGlobal && <SelectItem value={GLOBAL}>{tAgenda("cupos.allCenters")}</SelectItem>}
          </SelectContent>
        </Select>
        <span className="ml-auto text-sm text-muted-foreground tabular-nums">{year}</span>
      </div>

      {loading ? (
        <LoadingPanel rows={5} />
      ) : (
        <Panel title={t("tab")}>
          {festivos.length === 0 ? (
            <EmptyState>{t("empty")}</EmptyState>
          ) : (
            <RecordTable
              head={
                <>
                  <Th>{t("date")}</Th>
                  <Th>{t("name")}</Th>
                  <Th>{t("blocks")}</Th>
                  <Th right>{""}</Th>
                </>
              }
            >
              {festivos.map((f) => {
                const badgeLabel = ruleBadgeLabel(f);
                return (
                  <tr key={f.id}>
                    <Td className="font-mono tabular-nums">{f.date}</Td>
                    <Td>
                      {f.name}
                      {badgeLabel && (
                        <Badge variant="outline" className="ml-2">{badgeLabel}</Badge>
                      )}
                    </Td>
                    <Td>
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <Checkbox checked={f.blocksSchedule} onCheckedChange={() => toggleBloquea(f)} />
                        <span className={f.blocksSchedule ? "text-destructive" : "text-muted-foreground"}>
                          {f.blocksSchedule ? t("closes") : t("informative")}
                        </span>
                      </label>
                    </Td>
                    <Td className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={tc("delete")}
                        title={tc("delete")}
                        onClick={() => remove(f)}
                      >
                        <HugeiconsIcon icon={Delete02Icon} className="size-4" />
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </RecordTable>
          )}
        </Panel>
      )}

      <Panel title={t("add")}>
        <div className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("type")} htmlFor="festivo-type">
              <Select value={formType} onValueChange={(v) => setFormType(v as HolidayFormType)}>
                <SelectTrigger id="festivo-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">{tAvail("type.date")}</SelectItem>
                  <SelectItem value="once">{tAvail("type.once")}</SelectItem>
                  <SelectItem value="easter">{tAvail("type.easter")}</SelectItem>
                  <SelectItem value="nth_weekday">{tAvail("type.nth_weekday")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("name")} htmlFor="festivo-name" required>
              <Input id="festivo-name" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t("namePlaceholder")} />
            </Field>
          </div>

          {(formType === "date" || formType === "once") && (
            <Field label={t("date")} htmlFor="festivo-date" required>
              <DatePicker id="festivo-date" className="h-9 w-40" value={fecha} onChange={setFecha} />
            </Field>
          )}

          {formType === "easter" && (
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t("easterOffset")} htmlFor="festivo-easter-offset" hint={t("easterOffsetHint")} required>
                <Input
                  id="festivo-easter-offset"
                  type="number"
                  min={-70}
                  max={70}
                  className="h-9 w-28"
                  value={easterOffset}
                  onChange={(e) => setEasterOffset(e.target.value)}
                />
              </Field>
              <Button type="button" variant="outline" size="sm" onClick={() => setEasterOffset("-2")}>
                {t("goodFriday")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setEasterOffset("-3")}>
                {t("holyThursday")}
              </Button>
            </div>
          )}

          {formType === "nth_weekday" && (
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t("month")} htmlFor="festivo-rule-month">
                <Select value={ruleMonth} onValueChange={setRuleMonth}>
                  <SelectTrigger id="festivo-rule-month" className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m} value={String(m)}>
                        {format.dateTime(switchboardMonthDate(m), "monthLong")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("weekday")} htmlFor="festivo-rule-weekday">
                <Select value={ruleWeekday} onValueChange={setRuleWeekday}>
                  <SelectTrigger id="festivo-rule-weekday" className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SWITCHBOARD_WEEK_DAYS.map((code, i) => (
                      <SelectItem key={code} value={String(i + 1)}>
                        {format.dateTime(switchboardWeekdayDate(code), "weekdayLong")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label={t("which")} htmlFor="festivo-rule-nth">
                <Select value={ruleNth} onValueChange={setRuleNth}>
                  <SelectTrigger id="festivo-rule-nth" className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ORDINALS.map((n) => (
                      <SelectItem key={n} value={String(n)}>{t(`ordinal.${n}`)}</SelectItem>
                    ))}
                    <SelectItem value="-1">{t("ordinal.last")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}

          {preview.length > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{tAvail("preview")}</p>
              <div className="flex flex-wrap gap-4">
                {preview.map(({ year: y, resolved }) => (
                  <span key={y} className="tabular-nums">
                    <span className="text-muted-foreground">{y}:</span>{" "}
                    {resolved ? (
                      format.dateTime(new Date(Date.UTC(y, resolved.month - 1, resolved.day, 12)), "dayLong")
                    ) : (
                      <span className="text-muted-foreground">{t("noPreview")}</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t pt-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={bloquea} onCheckedChange={(v) => setBloquea(v === true)} />
              {t("closes")}
            </label>
            <Button type="button" className="ml-auto" onClick={add} disabled={busy || !canSubmit}>
              <HugeiconsIcon icon={Add01Icon} className="size-4" />
              {t("add")}
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
