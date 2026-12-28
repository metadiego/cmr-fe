"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Search01Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { buscarPaciente, crearFactura, type PacienteBusqueda } from "@/lib/api/facturas";
import { listTiposPrecio, type TipoPrecio } from "@/lib/api/precios";
import { listMedios, type MedioFacturacion } from "@/lib/api/facturacion-config";
import { listStaffByFunction, type PersonalEnAlcance } from "@/lib/api/personal";
import { apiErrorMessage } from "@/lib/api/errors";
import { useResource } from "@/hooks/use-resource";
import { useCentroGate } from "@/hooks/use-centro-gate";
import { patientDoctorOption } from "@/lib/medicos/patient-doctor-option";
import { Badge } from "@/components/ui/badge";
import { CentroPicker } from "@/components/facturacion/centro-picker";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/kit/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingRegion } from "@/components/kit/skeletons";
import { ShellCrumb } from "@/components/shell-crumb";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { formatPhone } from "@/lib/patients/phone-list";

// Owner, 14-oct-2026: the patient picker does not offer «facturar a terceros o empresa».
const SHOW_BILL_TO_THIRD_PARTY = false;

// Facturación GENERAL — punto de entrada propio (doc §5). GATE de centro (handoff picker):
// multi-tenant → si el admin puede ver >1 centro y no hay uno válido activo, EXIGE elegir centro
// antes del finder, y ese centro va como X-Tenant-ID en TODA la sesión de factura (finder, crear,
// y el editor lo hereda por ?centro=). 1 centro → auto. `contexto="consulta"` (handoff
// nueva-factura-de-consulta): mismo finder, crea el borrador con `context: 'consulta'` — el editor ya
// decide catálogo/caja por el `context` de la factura (isConsultationInvoice), sin cambio ahí.
export function VentaGeneral({ contexto = "general" }: { contexto?: "general" | "consulta" }) {
  const esConsulta = contexto === "consulta";
  const t = useTranslations("facturacion.general");
  const tList = useTranslations("facturacionList");
  const router = useRouter();
  const gate = useCentroGate();
  const listaHref = esConsulta ? "/billing/consultations" : "/billing/invoices";

  return (
    <PageContainer>
      {/* Way back = the top bar's breadcrumb, not an in-page link. */}
      <ShellCrumb label={esConsulta ? tList("nuevaFacturaConsulta") : tList("nuevaVenta")} replacesTitle />
      <PageHeader title={esConsulta ? t("titleConsulta") : t("title")} description={esConsulta ? t("helpConsulta") : t("help")} />

      {gate.cargando ? (
        <FinderSkeleton />
      ) : gate.sinCentro ? (
        <p className="text-sm text-muted-foreground">{t("sinCentro")}</p>
      ) : gate.necesitaPicker ? (
        // Elegir centro → SIEMPRE la lista de ese centro (nunca directo a crear).
        <CentroPicker centros={gate.centros} onPick={(id) => router.push(`${listaHref}?centro=${id}`)} />
      ) : (
        <Finder centro={gate.centro} contexto={contexto} listaHref={listaHref} />
      )}
    </PageContainer>
  );
}

// El finder + creación. TODO usa `centro` como X-Tenant-ID (no el selector global del header).
function Finder({ centro, contexto, listaHref }: { centro?: string; contexto: "general" | "consulta"; listaHref: string }) {
  const esConsulta = contexto === "consulta";
  const t = useTranslations("facturacion.general");
  const tc = useTranslations("common");
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [sel, setSel] = React.useState<PacienteBusqueda | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [tipoPrecioId, setTipoPrecioId] = React.useState("");
  // null = todavía no lo tocó el usuario para ESTE paciente → usar el medicoId del paciente
  // (issue #39). Cualquier otro valor (incluido "") = el usuario lo cambió a mano, no pisarlo.
  const [medicoOverride, setMedicoOverride] = React.useState<string | null>(null);
  const [medicoOverridePara, setMedicoOverridePara] = React.useState<string | null>(null);
  if (medicoOverridePara !== (sel?.id ?? null)) {
    setMedicoOverridePara(sel?.id ?? null);
    setMedicoOverride(null);
  }
  const medicoId = medicoOverride ?? sel?.doctorId ?? "";
  const [medioId, setMedioId] = React.useState("");
  // Facturar a un tercero (empresa/otra persona). Vacío = se factura al paciente.
  const [terceroOpen, setTerceroOpen] = React.useState(false);
  const [terceroNombre, setTerceroNombre] = React.useState("");
  const [terceroDoc, setTerceroDoc] = React.useState("");
  const [terceroTipo, setTerceroTipo] = React.useState<"persona" | "empresa">("empresa");

  const listasRes = useResource<TipoPrecio[]>(() => listTiposPrecio(), []);
  const listas = (listasRes.state.kind === "ok" ? listasRes.state.data : []).filter((l) => l.active !== false);
  const defaultId = (listas.find((l) => l.isDefault) ?? listas.find((l) => l.slug === "regular"))?.id ?? "";
  const listaSel = tipoPrecioId || defaultId;
  const medicosRes = useResource<PersonalEnAlcance[]>(() => listStaffByFunction("doctor", centro), [centro]);
  const medicos = medicosRes.state.kind === "ok" ? medicosRes.state.data : [];
  // The patient's doctor shows even when retired or from another center (not among the active ones).
  const doctorExtra = patientDoctorOption(medicos.map((m) => m.id), sel, centro);
  const mediosRes = useResource<MedioFacturacion[]>(() => listMedios(centro), [centro]);
  const medios = (mediosRes.state.kind === "ok" ? mediosRes.state.data : []).filter((m) => m.active !== false);

  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(id);
  }, [q]);

  const term = debounced.trim();
  const res = useResource<PacienteBusqueda[]>(
    () => (term.length >= 2 ? buscarPaciente(term, centro) : Promise.resolve([])),
    [term, centro],
  );
  const shown = term.length >= 2 ? (res.state.kind === "ok" ? res.state.data : []) : [];
  const loading = res.state.kind === "loading" && term.length >= 2;
  const nombre = (p: PacienteBusqueda) => (p.displayName || `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim()) || t("sinNombre");

  async function iniciar() {
    if (!sel || creating) return;
    setCreating(true);
    try {
      const f = await crearFactura(
        {
          patientId: sel.id,
          ...(esConsulta ? { context: "consulta" } : {}),
          ...(listaSel ? { priceTypeId: listaSel } : {}),
          ...(medicoId ? { doctorId: medicoId } : {}),
          ...(medioId ? { sourceId: medioId } : {}),
          ...(terceroNombre.trim()
            ? { billToName: terceroNombre.trim(), billToDocumentId: terceroDoc.trim() || undefined, billToType: terceroTipo }
            : {}),
        },
        centro,
      );
      // Fija el centro para TODA la sesión del editor (se propaga a catálogo/items/emitir/pagos).
      router.push(`/billing/invoices/${f.id}${centro ? `?centro=${centro}` : ""}`);
    } catch (err) {
      toast.error(apiErrorMessage(err));
      setCreating(false);
    }
  }

  return (
    <>
      {/* The session's center is the one in the app header's center selector (no bar here). */}
      <div className="mb-3 flex items-center gap-2 rounded-md border px-3">
        <HugeiconsIcon icon={Search01Icon} className="size-4 opacity-60" />
        <SearchInput autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} className="border-0 px-0 shadow-none focus-visible:ring-0" />
      </div>

      {/* Paciente SELECCIONADO: banner claro (no queda duda de que el clic funcionó) con acción a la vista. */}
      {sel ? (
        <div className="mb-4 flex items-center gap-3 rounded-md border border-primary/40 bg-primary/5 px-3 py-2.5">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{nombre(sel)}</div>
            <div className="truncate text-xs text-muted-foreground">
              {[sel.medicalRecordNumber && `${t("recordLabel")} ${sel.medicalRecordNumber}`, formatPhone(sel.primaryPhone)].filter(Boolean).join(" · ") || sel.documentId}
            </div>
          </div>
          <button type="button" onClick={() => setSel(null)} className="shrink-0 text-xs font-medium text-primary hover:underline">
            {t("cambiarPaciente")}
          </button>
        </div>
      ) : (
        <div className="mb-4 max-h-80 overflow-y-auto rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)]">
          {loading && <ResultRowsSkeleton />}
          {!loading && term.length < 2 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("hint")}</p>}
          {!loading && term.length >= 2 && shown.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t("noResults")}</p>}
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSel(p)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent/50"
            >
              <div className="min-w-0 flex-1">
                <span className="block font-medium">{nombre(p)}</span>
                {(p.medicalRecordNumber || p.primaryPhone || p.documentId) && (
                  <span className="block text-[11px] text-muted-foreground">
                    {[p.medicalRecordNumber && `${t("recordLabel")} ${p.medicalRecordNumber}`, formatPhone(p.primaryPhone)].filter(Boolean).join(" · ") || p.documentId}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Price list · doctor · referral on one line from md up. */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {listasRes.state.kind === "loading" && <SelectFieldSkeleton label={t("lista")} />}
        {medicosRes.state.kind === "loading" && <SelectFieldSkeleton label={t("medico")} />}
        {mediosRes.state.kind === "loading" && <SelectFieldSkeleton label={t("referencia")} />}
        {listas.length > 0 && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("lista")}</span>
            <Select value={listaSel} onValueChange={setTipoPrecioId}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{listas.map((l) => <SelectItem key={l.id} value={l.id}>{l.name ?? l.slug}</SelectItem>)}</SelectContent>
            </Select>
          </label>
        )}
        {medicos.length > 0 && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("medico")}</span>
            <Select value={medicoId || "__none__"} onValueChange={(v) => setMedicoOverride(v === "__none__" ? "" : v)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{t("sinMedico")}</SelectItem>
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
                            {doctorExtra.mark.kind === "retired" ? t("doctorRetired") : doctorExtra.mark.center || t("doctorOtherCenter")}
                          </Badge>
                        </>
                      ),
                    }
                  }
                />
              </SelectContent>
            </Select>
          </label>
        )}
        {medios.length > 0 && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("referencia")}</span>
            <Select value={medioId || "__none__"} onValueChange={(v) => setMedioId(v === "__none__" ? "" : v)}>
              <SelectTrigger className="w-full"><SelectValue placeholder={t("sinReferencia")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{t("sinReferencia")}</SelectItem>
                {medios.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
        )}
      </div>

      {/* Facturar a un tercero (empresa u otra persona) — hidden here by the owner (14-oct-2026); it is
          still set from the invoice's header dialog. */}
      {SHOW_BILL_TO_THIRD_PARTY && (
      <div className="mb-4 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)]">
        <button type="button" onClick={() => setTerceroOpen((o) => !o)} className="flex w-full items-center justify-between px-3 py-2 text-sm">
          <span className="font-medium">{t("terceroTitle")}</span>
          <span className="text-xs text-primary">{terceroOpen ? t("terceroHide") : t("terceroShow")}</span>
        </button>
        {terceroOpen && (
          <div className="grid gap-3 border-t p-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-muted-foreground">{t("terceroNombre")}</span>
              <Input value={terceroNombre} onChange={(e) => setTerceroNombre(e.target.value)} placeholder={t("terceroNombrePh")} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("terceroDoc")}</span>
              <Input value={terceroDoc} onChange={(e) => setTerceroDoc(e.target.value)} placeholder="ID" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("terceroTipo")}</span>
              <Select value={terceroTipo} onValueChange={(v) => setTerceroTipo(v as "persona" | "empresa")}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="empresa">{t("terceroEmpresa")}</SelectItem>
                  <SelectItem value="persona">{t("terceroPersona")}</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>
        )}
      </div>
      )}

      <div className="flex gap-2">
        <Button variant="outline" asChild>
          <Link href={`${listaHref}${centro ? `?centro=${centro}` : ""}`}>{tc("cancel")}</Link>
        </Button>
        <Button className="flex-1" onClick={iniciar} disabled={!sel || creating}>
          {creating ? t("creando") : esConsulta ? t("iniciarConsulta") : t("iniciar")}
        </Button>
      </div>
    </>
  );
}

// Loading placeholders (docs/specs/2026-10-10-skeletons-de-carga.md): same boxes as the finder.

/** A catalog-fed select (price list, doctor, referral) while its options load: real label, h-9 bar. */
function SelectFieldSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Skeleton className="h-9 w-full" />
    </LoadingRegion>
  );
}

/** Patient search results while the search runs (name + record line per row). */
function ResultRowsSkeleton() {
  return (
    <LoadingRegion>
      {["w-44", "w-36", "w-52"].map((w, i) => (
        <div key={i} className="flex flex-col gap-1.5 px-3 py-2.5">
          <Skeleton className={"h-4 " + w} />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </LoadingRegion>
  );
}

/** The finder before the center gate resolves: center bar, search box, results box, fields, CTA. */
function FinderSkeleton() {
  return (
    <LoadingRegion>
      <Skeleton className="mb-3 h-9 w-full" />
      <div className="mb-4 rounded-md bg-card px-3 py-8 ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)]">
        <Skeleton className="mx-auto h-4 w-56" />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <span className="flex h-4 items-center"><Skeleton className="h-3 w-20" /></span>
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 flex-1" />
      </div>
    </LoadingRegion>
  );
}
