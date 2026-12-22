"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { getMyCentros, updateDatosFiscales, type Centro, type DatosFiscalesPayload } from "@/lib/api/centers";
import { useResource } from "@/hooks/use-resource";
import { useCan } from "@/hooks/use-can";
import { useConfigCenters, type ConfigCenter } from "@/hooks/use-config-centers";
import { apiErrorMessage } from "@/lib/api/errors";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/kit/panel";
import { Switch } from "@/components/ui/switch";
import { Field } from "@/components/kit/field";
import { formatPhone } from "@/lib/patients/phone-list";
import { Checkbox } from "@/components/ui/checkbox";
import { SAME_DAY_CHANNELS, readSameDayChannels, toggleSameDayChannel } from "@/lib/centers/same-day-channels";

// Configuración → Factura: header/footer fiscal POR CENTRO. Lee del Centro (getMyCentros trae los
// campos crudos direccionFiscal+zip) y guarda con PUT /centros/:id/datos-fiscales (RBAC
// centro.fiscal.write). Handoff fe-config-header-footer-factura. Sigue al selector del encabezado
// (Bayamón | Caguas | Ambos), nunca un selector propio — datos fiscales del recibo son
// dinero-adyacente, exactamente el riesgo que cerró handoff-apariencia-sigue-al-centro-activo.
export default function ConfigFacturaPage() {
  const t = useTranslations("configFactura");
  const tc = useTranslations("common");
  // Full Centro records (logoUrl, legalName, etc.) still come from getMyCentros; useConfigCenters
  // only decides WHICH ones to show, following the header.
  const centrosRes = useResource<Centro[]>(() => getMyCentros(), []);
  const centrosPorId = new Map((centrosRes.state.kind === "ok" ? centrosRes.state.data : []).map((c) => [c.id, c]));
  const configCenters = useConfigCenters();

  return (
    <PageContainer>
      <PageHeader title={t("title")} description={t("help")} />

      {(centrosRes.state.kind === "loading" || configCenters.kind === "loading") && (
        <p className="text-sm text-muted-foreground">{tc("loading")}</p>
      )}
      {configCenters.kind === "fail" && (
        <p className="text-sm text-destructive">{t("centroLoadFail")}</p>
      )}
      {configCenters.kind === "none-active" && (
        <p className="text-sm text-muted-foreground">{t("centroEligeArriba")}</p>
      )}
      {configCenters.kind === "ok" && configCenters.centers.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("noCentros")}</p>
      )}
      {configCenters.kind === "ok" && centrosRes.state.kind === "ok" && configCenters.centers.length > 0 && (
        <div className="space-y-10">
          {configCenters.centers.map((c: ConfigCenter) => {
            const centro = centrosPorId.get(c.id);
            if (!centro) return null;
            return (
              <div key={c.id} className="space-y-4">
                {configCenters.centers.length > 1 && (
                  <h2 className="flex items-center gap-2 text-sm font-medium">
                    {c.color && (
                      <span
                        aria-hidden
                        className="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
                        style={{ backgroundColor: c.color }}
                      />
                    )}
                    {c.name}
                  </h2>
                )}
                <FiscalForm centro={centro} onSaved={centrosRes.reload} />
              </div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}

type FormState = {
  logoUrl: string;
  nombreLegal: string;
  nombreComercial: string;
  registroFiscal: string;
  registroFiscalLabel: string;
  telefono: string;
  direccionFiscal: string;
  zip: string;
  web: string;
  pieFactura: string;
  frontdeskAutopresente: boolean;
  autoPresenteMismoDia: boolean;
  /** null = the BE does not send the list yet: hidden and never sent. */
  autoPresentChannels: string[] | null;
  frontdeskMuestraConsulta: boolean;
  frontdeskOrdenConsulta: string;
  reopenEnabled: boolean;
  reopenWindowDays: string;
  /** null = the BE does not send the setting yet (cmr-be #882 not deployed): hidden and never sent. */
  transfersRequireAcceptance: boolean | null;
};

function seed(c: Centro): FormState {
  return {
    logoUrl: c.logoUrl ?? "",
    nombreLegal: c.legalName ?? "",
    nombreComercial: c.tradeName ?? "",
    registroFiscal: c.taxRegistration ?? "",
    registroFiscalLabel: c.taxRegistrationLabel ?? "",
    telefono: c.phone ?? "",
    direccionFiscal: c.taxAddress ?? "",
    zip: c.zipCode ?? "",
    web: c.website ?? "",
    pieFactura: c.invoiceFooter ?? "",
    // Enganche facturación↔frontdesk (auto-presente al saldar). Default true si el BE aún no lo trae.
    frontdeskAutopresente: c.frontdeskAutoPresent ?? true,
    // Auto-presente al AGENDAR para hoy. Default FALSE (al revés que el de saldar). Handoff el-tercer-interruptor.
    autoPresenteMismoDia: c.autoPresentSameDayBooking ?? false,
    autoPresentChannels: readSameDayChannels(c.autoPresentSameDayChannels),
    // Pestaña Consulta en Frontdesk. Default mostrarla (lo mismo que decide el BE si el centro nunca
    // lo tocó); orden vacío = "al final".
    frontdeskMuestraConsulta: c.frontdeskShowsConsultation ?? true,
    frontdeskOrdenConsulta: c.frontdeskConsultationOrder != null ? String(c.frontdeskConsultationOrder) : "",
    // Reopen an issued invoice to correct it (same number). BE defaults: on, no time limit (null).
    reopenEnabled: c.invoiceReopenEnabled ?? true,
    reopenWindowDays: c.invoiceReopenWindowDays != null ? String(c.invoiceReopenWindowDays) : "",
    transfersRequireAcceptance: typeof c.transfersRequireAcceptance === "boolean" ? c.transfersRequireAcceptance : null,
  };
}

function FiscalForm({ centro, onSaved }: { centro: Centro; onSaved: () => void }) {
  const t = useTranslations("configFactura");
  const tc = useTranslations("common");
  const { can } = useCan();
  const canWrite = can("centro.fiscal.write");
  // Sembrado por `key={centro.id}` en el padre → initializer fresco al cambiar de centro (sin effect).
  const [form, setForm] = React.useState<FormState>(() => seed(centro));
  const [saving, setSaving] = React.useState(false);
  const set = <K extends keyof FormState>(k: K, v: string) => setForm((p) => ({ ...p, [k]: v }));

  async function guardar() {
    setSaving(true);
    // Patch parcial: todos los campos que gestiona el form (string vacío = limpiar).
    const payload: DatosFiscalesPayload = {
      logoUrl: form.logoUrl.trim(),
      legalName: form.nombreLegal.trim(),
      tradeName: form.nombreComercial.trim(),
      taxRegistration: form.registroFiscal.trim(),
      taxRegistrationLabel: form.registroFiscalLabel.trim(),
      phone: form.telefono.trim(),
      taxAddress: form.direccionFiscal.trim(),
      zipCode: form.zip.trim(),
      website: form.web.trim(),
      invoiceFooter: form.pieFactura,
      frontdeskAutoPresent: form.frontdeskAutopresente,
      autoPresentSameDayBooking: form.autoPresenteMismoDia,
      ...(form.autoPresentChannels != null ? { autoPresentSameDayChannels: form.autoPresentChannels } : {}),
      frontdeskShowsConsultation: form.frontdeskMuestraConsulta,
      frontdeskConsultationOrder: form.frontdeskOrdenConsulta.trim() === "" ? null : Number(form.frontdeskOrdenConsulta),
      invoiceReopenEnabled: form.reopenEnabled,
      invoiceReopenWindowDays: form.reopenWindowDays.trim() === "" ? null : Number(form.reopenWindowDays),
      // Only when the BE sent it: an unknown field would make the whole save fail before cmr-be #882.
      ...(form.transfersRequireAcceptance != null ? { transfersRequireAcceptance: form.transfersRequireAcceptance } : {}),
    } as DatosFiscalesPayload;
    try {
      await updateDatosFiscales(centro.id, payload);
      toast.success(t("saved"));
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        {/* Encabezado */}
        <section className="space-y-4 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-5">
          <h2 className="text-sm font-semibold">{t("headerTitle")}</h2>
          <Field label={t("f.logoUrl")} htmlFor="invoice-logoUrl" hint={t("f.logoUrlHint")}>
            <Input id="invoice-logoUrl" value={form.logoUrl} onChange={(e) => set("logoUrl", e.target.value)} placeholder="https://…" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("f.nombreLegal")} htmlFor="invoice-nombreLegal"><Input id="invoice-nombreLegal" value={form.nombreLegal} onChange={(e) => set("nombreLegal", e.target.value)} /></Field>
            <Field label={t("f.nombreComercial")} htmlFor="invoice-nombreComercial"><Input id="invoice-nombreComercial" value={form.nombreComercial} onChange={(e) => set("nombreComercial", e.target.value)} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
            <Field label={t("f.registroFiscal")} htmlFor="invoice-registroFiscal"><Input id="invoice-registroFiscal" value={form.registroFiscal} onChange={(e) => set("registroFiscal", e.target.value)} /></Field>
            <Field label={t("f.registroFiscalLabel")} htmlFor="invoice-registroFiscalLabel"><Input id="invoice-registroFiscalLabel" value={form.registroFiscalLabel} onChange={(e) => set("registroFiscalLabel", e.target.value)} placeholder="MN" /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("f.telefono")} htmlFor="invoice-telefono"><Input id="invoice-telefono" value={form.telefono} onChange={(e) => set("telefono", e.target.value)} /></Field>
            <Field label={t("f.web")} htmlFor="invoice-web"><Input id="invoice-web" value={form.web} onChange={(e) => set("web", e.target.value)} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
            <Field label={t("f.direccionFiscal")} htmlFor="invoice-direccionFiscal"><Input id="invoice-direccionFiscal" value={form.direccionFiscal} onChange={(e) => set("direccionFiscal", e.target.value)} /></Field>
            <Field label={t("f.zip")} htmlFor="invoice-zip"><Input id="invoice-zip" value={form.zip} onChange={(e) => set("zip", e.target.value)} /></Field>
          </div>
        </section>

        {/* Pie */}
        <section className="space-y-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-5">
          <h2 className="text-sm font-semibold">{t("footerTitle")}</h2>
          <Field label={t("f.pieFactura")} htmlFor="invoice-pieFactura" hint={t("f.pieFacturaHint")}>
            <Textarea id="invoice-pieFactura" rows={4} value={form.pieFactura} onChange={(e) => set("pieFactura", e.target.value)} />
          </Field>
        </section>

        {/* Enganche facturación ↔ frontdesk */}
        <section className="space-y-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-5">
          <h2 className="text-sm font-semibold">{t("autopresenteTitle")}</h2>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-sm font-medium">{t("autopresenteLabel")}</span>
              <p className="text-xs text-muted-foreground">{t("autopresenteHelp")}</p>
            </div>
            <Switch
              checked={form.frontdeskAutopresente}
              disabled={!canWrite}
              onCheckedChange={(v) => setForm((p) => ({ ...p, frontdeskAutopresente: v }))}
            />
          </div>
          {/* Tercer interruptor (BE PR #382): agendar para HOY desde «Programar Citas» nace Presente.
              Default APAGADO a propósito. Handoff el-tercer-interruptor-de-auto-presente. */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-sm font-medium">{t("autopresenteMismoDiaLabel")}</span>
              <p className="text-xs text-muted-foreground">{t("autopresenteMismoDiaHelp")}</p>
            </div>
            <Switch
              checked={form.autoPresenteMismoDia}
              disabled={!canWrite}
              onCheckedChange={(v) => setForm((p) => ({ ...p, autoPresenteMismoDia: v }))}
            />
          </div>
          {form.autoPresentChannels != null && (
            <fieldset className="space-y-2" disabled={!canWrite || !form.autoPresenteMismoDia}>
              <legend className="text-xs font-medium text-muted-foreground">{t("sameDayChannels.title")}</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {SAME_DAY_CHANNELS.map((ch) => (
                  <label key={ch} className="flex items-center gap-2 text-sm has-[:disabled]:opacity-50">
                    <Checkbox
                      checked={form.autoPresentChannels?.includes(ch) ?? false}
                      disabled={!canWrite || !form.autoPresenteMismoDia}
                      onCheckedChange={(v) =>
                        setForm((p) => ({ ...p, autoPresentChannels: toggleSameDayChannel(p.autoPresentChannels ?? [], ch, v === true) }))
                      }
                    />
                    {t(`sameDayChannels.${ch}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </section>

        {/* Pestaña Consulta en Frontdesk (handoff consulta-como-pestana-del-frontdesk) */}
        <section className="space-y-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-5">
          <h2 className="text-sm font-semibold">{t("consultaTabTitle")}</h2>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-sm font-medium">{t("consultaTabLabel")}</span>
              <p className="text-xs text-muted-foreground">{t("consultaTabHelp")}</p>
            </div>
            <Switch
              checked={form.frontdeskMuestraConsulta}
              disabled={!canWrite}
              onCheckedChange={(v) => setForm((p) => ({ ...p, frontdeskMuestraConsulta: v }))}
            />
          </div>
          {form.frontdeskMuestraConsulta && (
            <Field label={t("consultaTabOrden")} htmlFor="invoice-consultaTabOrden" hint={t("consultaTabOrdenHint")}>
              <Input id="invoice-consultaTabOrden"
                type="number"
                inputMode="numeric"
                value={form.frontdeskOrdenConsulta}
                disabled={!canWrite}
                onChange={(e) => setForm((p) => ({ ...p, frontdeskOrdenConsulta: e.target.value }))}
                placeholder={t("consultaTabOrdenPlaceholder")}
                className="max-w-[10rem]"
              />
            </Field>
          )}
        </section>

        {/* Reopen an issued invoice (handoff reabrir-factura-handoff-fe) */}
        <section className="space-y-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-5">
          <h2 className="text-sm font-semibold">{t("reopenTitle")}</h2>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-sm font-medium">{t("reopenLabel")}</span>
              <p className="text-xs text-muted-foreground">{t("reopenHelp")}</p>
            </div>
            <Switch
              checked={form.reopenEnabled}
              disabled={!canWrite}
              onCheckedChange={(v) => setForm((p) => ({ ...p, reopenEnabled: v }))}
            />
          </div>
          {form.reopenEnabled && (
            <Field label={t("reopenWindow")} htmlFor="invoice-reopenWindow" hint={t("reopenWindowHint")}>
              <Input id="invoice-reopenWindow"
                type="number"
                inputMode="numeric"
                min={0}
                value={form.reopenWindowDays}
                disabled={!canWrite}
                onChange={(e) => setForm((p) => ({ ...p, reopenWindowDays: e.target.value }))}
                placeholder={t("reopenWindowPlaceholder")}
                className="max-w-[10rem]"
              />
            </Field>
          )}
        </section>

        {/* Incoming transfers: the DESTINATION center decides whether they wait for acceptance (cmr-be #882). */}
        {form.transfersRequireAcceptance != null && (
          <Panel title={t("transfersTitle")}>
            <div className="flex items-start justify-between gap-4 px-5 py-4">
              <div className="space-y-0.5">
                <label htmlFor="invoice-transfersRequireAcceptance" className="text-sm font-medium">{t("transfersRequireAcceptance")}</label>
                <p className="text-xs text-muted-foreground">{t("transfersRequireAcceptanceHelp")}</p>
              </div>
              <Switch
                id="invoice-transfersRequireAcceptance"
                checked={form.transfersRequireAcceptance}
                disabled={!canWrite}
                onCheckedChange={(v) => setForm((p) => ({ ...p, transfersRequireAcceptance: v }))}
              />
            </div>
          </Panel>
        )}

        <div className="flex items-center gap-3">
          <Button onClick={guardar} disabled={saving || !canWrite}>{saving ? tc("saving") : tc("save")}</Button>
          {!canWrite && <span className="text-xs text-muted-foreground">{t("noPermiso")}</span>}
        </div>
      </div>

      {/* Vista previa (branding del recibo, en vivo) */}
      <aside className="lg:sticky lg:top-6 h-fit rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] p-4">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t("preview")}</span>
        <div className="mt-3 space-y-1 rounded-lg bg-background p-4 text-center text-xs">
          {form.logoUrl.trim() ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={form.logoUrl} alt="logo" className="mx-auto mb-2 max-h-16 object-contain" />
          ) : null}
          {form.nombreLegal && <div className="text-sm font-bold uppercase">{form.nombreLegal}</div>}
          {form.nombreComercial && <div className="font-medium">{form.nombreComercial}</div>}
          <div className="font-medium">{centro.name}</div>
          {form.registroFiscal && <div>{(form.registroFiscalLabel || "MN")}: {form.registroFiscal}</div>}
          {(form.direccionFiscal || form.zip) && <div>{[form.direccionFiscal, form.zip].filter(Boolean).join(", ")}</div>}
          {form.telefono && <div>{formatPhone(form.telefono)}</div>}
          {form.web && <div>{form.web}</div>}
          {form.pieFactura && (
            <div className="mt-3 whitespace-pre-line border-t pt-2 text-left text-[10px] text-muted-foreground">{form.pieFactura}</div>
          )}
        </div>
      </aside>
    </div>
  );
}
