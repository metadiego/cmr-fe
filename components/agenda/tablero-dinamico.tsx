"use client";

import * as React from "react";
import { optionOfStaffRow } from "@/lib/pickers/works-here";
import { cn } from "@/lib/utils";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";

import { HugeiconsIcon } from "@hugeicons/react";
import { Notification03Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";

import type { ColumnaEfectiva, CitaFila } from "@/lib/api/agenda-dia";
import { editarCelda, type Opcion, type Transicion } from "@/lib/api/tablero";
import { facturarCita } from "@/lib/api/facturas";
import { asignarEnfermeraVitales } from "@/lib/api/citas";
import { listPersonalPorCapacidad } from "@/lib/api/personal";
import { toastError } from "@/lib/api/errors";
import { parseDayUTC } from "@/lib/format/fecha";
import { usePersistenciaToast } from "@/hooks/use-persistencia-toast";
import { useCan } from "@/hooks/use-can";
import { Badge } from "@/components/ui/badge";
import { CeldaEditable } from "@/components/tablero/celda-editable";
import { PriorityFlagsBadges } from "@/components/clientes/priority-flags-badges";
import { CeldaSelect } from "@/components/tablero/celda-select";
import { CeldaToggleHora } from "@/components/tablero/celda-toggle-hora";
import { CeldaToggleIcon } from "@/components/tablero/celda-toggle-icon";
import { FlujoAtencion, type PostAccionCtx, type EhrGateCtx } from "@/components/tablero/flujo-atencion";
import { PostAccionHost } from "@/components/tablero/post-accion";
import { EhrGateHost } from "@/components/tablero/ehr-readiness-modal";
import { PanelNotificarModal } from "@/components/frontdesk/panel-notificar-modal";
import { NextAppointmentCell } from "@/components/citas/next-appointment-cell";
import { BoardHeadSkeleton, BoardRowsSkeleton } from "@/components/agenda/tablero-dinamico-skeleton";
import { readAllowedActions } from "@/lib/lifecycle/allowed-actions";

// Single renderer for the metadata-driven board (dynamic columns). Header per
// labelKey, cell per column `tipo`; the "accion" column becomes CitaActions.
// Shared by the call-center day-view and the Atención (AP) board so there's one
// dynamic-column implementation.

// Effective column colour: the user's personalization (render.color) wins over
// the admin's board colour (col.color). null = default styling.
export function colColor(col: ColumnaEfectiva): string | null {
  const r = col.render as Record<string, unknown> | null;
  const userColor = r && typeof r.color === "string" ? (r.color as string) : null;
  return userColor ?? col.color ?? null;
}

// Resumen de factura (tipo REUSABLE "factura"): el binding trae un objeto
// { numero, total, saldo, estado, modoPago, usuario }. Cualquier tablero de cita
// puede componer una columna tipo "factura" (p.ej. la columna "pago" de atención).
// Con `citaId` la celda es un ATAJO a la factura: resuelve el borrador de la cita
// (POST /invoices/appointment/:citaId, idempotente → devuelve la que ya existe) y
// abre la pantalla de facturación. Sin `citaId` es solo lectura (otros contextos).
function FacturaCell({ value, citaId, centroId }: { value: unknown; citaId?: string; centroId?: string }) {
  const t = useTranslations("tableroBoard");
  const tRoot = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [busy, setBusy] = React.useState(false);
  const f = (value && typeof value === "object" ? value : null) as
    | { numero?: unknown; total?: unknown; saldo?: unknown; estado?: unknown; modoPago?: unknown; usuario?: unknown }
    | null;
  if (!f || (f.numero == null && !f.estado)) return <span className="text-muted-foreground">—</span>;
  const estado = String(f.estado ?? "");
  const tone =
    estado === "borrador" ? "#D97706" : estado === "anulada" ? "#E11D48" : "#15803D";
  const saldo = Number(f.saldo ?? 0);
  const money = (v: unknown) => `$${Number(v ?? 0).toFixed(2)}`;
  const sub = [f.modoPago, f.usuario].map((x) => (x == null ? "" : String(x))).filter(Boolean).join(" · ");
  const contenido = (
    <div className="flex flex-col gap-0.5 text-xs leading-tight">
      <div className="flex flex-wrap items-center gap-1.5">
        {estado && (
          <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ color: tone, backgroundColor: `color-mix(in srgb, ${tone} 14%, transparent)` }}>
            {estado.charAt(0).toUpperCase() + estado.slice(1)}
          </span>
        )}
        {f.numero != null && <span className="font-mono tabular-nums text-muted-foreground">F{String(f.numero)}</span>}
        {f.total != null && <span className="font-semibold tabular-nums">{money(f.total)}</span>}
      </div>
      {sub && <span className="truncate text-muted-foreground">{sub}</span>}
      {saldo > 0 && <span className="font-medium text-warning-foreground">{t("balance")}: {money(saldo)}</span>}
    </div>
  );
  if (!citaId) return contenido;
  async function abrir() {
    if (busy) return;
    setBusy(true);
    try {
      const inv = await facturarCita(citaId!, centroId);
      // "volver" = esta misma pantalla (pathname+query) — devuelve a quien llamó, no a un destino
      // fijo: esta celda se usa igual en la agenda de call-center que en el tablero de Atención.
      const qsActual = searchParams.toString();
      const qp = new URLSearchParams();
      if (centroId) qp.set("centro", centroId);
      qp.set("volver", pathname + (qsActual ? `?${qsActual}` : ""));
      router.push(`/billing/invoices/${(inv as { id: string }).id}?${qp.toString()}`);
    } catch (err) {
      toastError(err, tRoot);
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={abrir}
      disabled={busy}
      title={t("openInvoice")}
      aria-label={t("openInvoice")}
      className="group -mx-1 flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-muted disabled:opacity-50"
    >
      {contenido}
      <HugeiconsIcon icon={ArrowRight01Icon} className="ml-auto size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}

// Tipo de consulta como badge coloreado (render.kind="tipoConsulta"). Acepta objeto
// {clave,nombre,color} (ideal BE) o string (mínimo). Reusable en cualquier tablero.
function TipoConsultaCell({ value }: { value: unknown }) {
  const o = value && typeof value === "object" ? (value as { nombre?: unknown; color?: unknown }) : null;
  const nombre = o?.nombre != null ? String(o.nombre) : value != null && value !== "" ? String(value) : "";
  if (!nombre) return <span className="text-muted-foreground">—</span>;
  const color = o?.color ? String(o.color) : null;
  const style = color ? { color, borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined;
  return <Badge variant="secondary" style={style}>{nombre}</Badge>;
}

// Fecha corta y legible (binding fecha, p.ej. cita.proxCita). null → "—".
// Goes through the shared `dayMonthYear` format: the old hand-rolled locale ternary had
// to be repeated at every call site, and its `+ "T00:00:00"` (LOCAL midnight) shifted the
// day back for any browser east of the clinic.
function fmtFecha(v: unknown, format: ReturnType<typeof useFormatter>): string {
  if (v == null || v === "") return "—";
  const d = parseDayUTC(v);
  return d ? format.dateTime(d, "dayMonthYear") : String(v);
}

export function Cell({ col, value }: { col: ColumnaEfectiva; value: unknown }) {
  const format = useFormatter();
  const text = value == null || value === "" ? "—" : String(value);
  const kind = (col.render as Record<string, unknown> | null)?.kind;
  // Renderers especiales por DATO (render.kind), no por tipo → reusables sin tocar
  // el enum de tipos del BE.
  if (kind === "factura") return <FacturaCell value={value} />;
  if (kind === "tipoConsulta") return <TipoConsultaCell value={value} />;
  // Defensivo: un binding que resuelve a OBJETO NUNCA debe caer a "[object Object]".
  if (value != null && typeof value === "object") return <FacturaCell value={value} />;
  if (col.tipo === "fecha") return <span className="whitespace-nowrap tabular-nums">{fmtFecha(value, format)}</span>;
  if (col.tipo === "badge") {
    // Color por-VALOR opcional (dato: render.valueColors {valor:hex}); si no, el
    // color fijo de la columna. Label humanizado (borrador → Borrador). Sin hardcode.
    const raw = value == null || value === "" ? "" : String(value);
    const valueColors = (col.render as Record<string, unknown> | null)?.valueColors as Record<string, string> | undefined;
    const c = (raw && valueColors?.[raw]) || colColor(col);
    const style = c
      ? { color: c, borderColor: c, backgroundColor: `color-mix(in srgb, ${c} 12%, transparent)` }
      : undefined;
    return <Badge variant="secondary" style={style}>{raw ? titleCase(raw) : "—"}</Badge>;
  }
  if (col.tipo === "accion") return <span className="text-muted-foreground">·</span>;
  if (col.tipo === "derivado") {
    return <span className="font-mono text-xs text-muted-foreground">{value == null || value === "" ? "—" : String(value)}</span>;
  }
  return <span className={col.tipo === "hora" ? "font-mono" : undefined}>{text}</span>;
}

// Celda de NOTIFICAR (campana) reusable: abre el modal del panel (mismo que Frontdesk) y, opcional,
// asigna la enfermera reusando la columna `fd_enfermera` (editarCelda) — el BE resuelve el binding a la
// entidad del tablero (cita en Atención, sesión en un servicio). Se activa por render.kind === "notificar".
export function NotificarCell({
  col,
  fila,
  tablero,
  centroId,
  optionsByCol,
  onRefresh,
  inline = false,
}: {
  col: ColumnaEfectiva;
  fila: CitaFila;
  tablero?: string;
  centroId?: string;
  optionsByCol?: Record<string, Opcion[]>;
  onRefresh?: () => void;
  /** Patient desk block headers: the assignee as a pill left of the bell, one line high. */
  inline?: boolean;
}) {
  const t = useTranslations("frontdesk");
  const tRoot = useTranslations();
  const notifyPersistencia = usePersistenciaToast();
  const [open, setOpen] = React.useState(false);
  // El render manda TODO (data-driven): panel/sección del aviso; y para el asignado: de qué columna sale
  // (`asignadoDe`, p. ej. fd_enfermera), dónde se escribe (`asignadoWriteBinding`, p. ej. cita.enfermeraId
  // en Atención / sesion.enfermeraId en un servicio) y si se pinta bajo la campana (`mostrarAsignado`).
  // See docs/specs/notificar-enfermera-en-celda.md + HANDOFF-regresion-modal-notificar-atencion.
  const render = (col.render ?? {}) as {
    panel?: string;
    seccion?: string;
    mostrarAsignado?: boolean;
    asignadoDe?: string;
    asignadoBinding?: string;
    asignadoWriteBinding?: string;
  };
  const asignadoDe = render.asignadoDe ?? "fd_enfermera";
  // ¿La asignación se escribe en la CITA (Atención) o en la SESIÓN (servicio)? Lo dice el writeBinding
  // (o, en su defecto, el binding resuelto de la columna). Determina la llamada y de dónde salen las opciones.
  const writeBinding = render.asignadoWriteBinding ?? String(col.binding ?? "");
  const esCita = writeBinding.startsWith("cita.");
  // Nombre asignado y su id: proyectados en la FILA por el BE (fd_enfermera + fd_enfermera__valor),
  // exista o no la columna en este tablero. `asignadoBinding` es informativo (enfermera.nombre).
  const nombreAsignado = typeof fila[asignadoDe] === "string" ? (fila[asignadoDe] as string) : "";
  const valorAsignado = fila[`${asignadoDe}__valor`];

  // Opciones del selector: si la columna está COLOCADA en este tablero, sus opciones ya vienen resueltas
  // (services); si NO (Atención), se pide el roster por capacidad — la misma gente, agnóstico al tablero.
  const opcionesColumna = optionsByCol?.[asignadoDe] ?? [];
  const [roster, setRoster] = React.useState<Opcion[]>([]);
  React.useEffect(() => {
    if (!open || opcionesColumna.length) return;
    // Capacidad = la clave sin el prefijo de columna (fd_enfermera → enfermera).
    const capacidad = asignadoDe.replace(/^fd_/, "") || "enfermera";
    let active = true;
    listPersonalPorCapacidad(capacidad, centroId)
      .then((list) => {
        if (active) setRoster(list.map(optionOfStaffRow));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [open, opcionesColumna.length, asignadoDe, centroId]);
  const enfermeras = opcionesColumna.length ? opcionesColumna : roster;
  // The saved nurse as the row carries it (name, else id): the picker's `current` resolves it.
  const enfermeraActual = (typeof nombreAsignado === "string" && nombreAsignado) || (typeof valorAsignado === "string" ? valorAsignado : undefined);

  async function asignar(pid: string) {
    if (!tablero) return;
    try {
      if (esCita) {
        // Atención: la enfermera de vitales vive en la cita (writeBinding cita.enfermeraId → enfermeraVitalesId).
        // (Esta ruta es una transición de cita, aún sin certificado de persistencia — pendiente en el BE.)
        await asignarEnfermeraVitales(fila.id, pid || null, centroId);
      } else {
        // Servicio: la columna de enfermera está colocada; se escribe por celda (resuelve sesion.enfermeraId).
        // Certifica con lo que quedó en la base.
        const { persistencia } = await editarCelda({ boardSlug: tablero, entityId: fila.id, column: asignadoDe, value: pid }, centroId);
        notifyPersistencia(persistencia, tRoot.has("frontdesk.enfermera") ? tRoot("frontdesk.enfermera") : undefined);
      }
      onRefresh?.();
    } catch (e) {
      toastError(e, tRoot);
    }
  }

  // Récord del paciente para el subtítulo (NO el nombre repetido). Sin récord, la línea se omite.
  const record = typeof fila.record === "string" ? fila.record : "";

  return (
    <div className={inline ? "flex flex-row-reverse items-center gap-1" : "flex flex-col items-start"}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={t("notificarAlPanel")}
        title={t("notificarAlPanel")}
      >
        <HugeiconsIcon icon={Notification03Icon} className="size-4" />
      </button>
      {render.mostrarAsignado && nombreAsignado && (
        <div
          title={nombreAsignado}
          className={cn("truncate text-[11px] text-muted-foreground", inline ? "max-w-[11rem] rounded-full bg-card px-2 py-0.5 font-medium ring-1 ring-foreground/10" : "mt-0.5 max-w-[9rem] leading-tight")}
        >
          {nombreAsignado}
        </div>
      )}
      {open && (
        <PanelNotificarModal
          open={open}
          onOpenChange={setOpen}
          panelClave={render.panel ?? "enfermeria"}
          seccion={render.seccion ?? ""}
          // La entidad la dice el binding que ya resuelve el BE: `cita.*` en Atención, `sesion.*` en un
          // servicio. Sin esto el aviso de una cita salía como sesión y el servidor respondía 404.
          {...(esCita ? { citaId: fila.id } : { sesionId: fila.id })}
          servicioNombre={String(fila.paciente ?? t("notificarAlPanel"))}
          pacienteNombre={record}
          enfermeras={enfermeras}
          enfermeraActual={enfermeraActual}
          onAsignarEnfermera={tablero ? asignar : undefined}
          centro={centroId}
        />
      )}
    </div>
  );
}

const AVATAR_PALETTE = ["#0D9488", "#0284C7", "#7C3AED", "#D97706", "#15803D", "#E11D48", "#0891B2", "#4F46E5", "#DB2777"];
function avatarColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}
function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

// Dedupe columns by clave (combined agenda repeats them) and drop ones the user
// lacks permission for.
export function useVisibleColumns(columnas: ColumnaEfectiva[]): ColumnaEfectiva[] {
  const { can } = useCan();
  const seen = new Set<string>();
  return columnas
    .filter((c) => (seen.has(c.clave) ? false : (seen.add(c.clave), true)))
    .filter((c) => !c.permiso || can(c.permiso));
}

export type BoardColumnGroup = { kind: "col"; col: ColumnaEfectiva } | { kind: "flow"; group: string; cols: ColumnaEfectiva[] };

export function TableroDinamico({
  columnas,
  filas,
  renderAccion,
  emptyLabel,
  // Editable-cell plumbing (optional; supplied by the generic board). Without
  // these, cells render read-only exactly as before.
  tablero,
  centroId,
  onRefresh,
  optionsByCol,
  transiciones,
  estados,
  density,
  loading,
  leadWidths,
}: {
  columnas: ColumnaEfectiva[];
  filas: CitaFila[];
  // Renders the cell for an "accion" column (declarative actions per row). Recibe la COLUMNA para que el
  // padre decida por ella (su render), no por el binding — hay tableros con varias columnas accion.
  renderAccion?: (fila: CitaFila, col: ColumnaEfectiva) => React.ReactNode;
  emptyLabel?: string;
  tablero?: string;
  centroId?: string;
  onRefresh?: () => void;
  optionsByCol?: Record<string, Opcion[]>;
  transiciones?: Transicion[];
  estados?: { clave: string; orden: number; color?: string | null }[];
  density?: "comodo" | "compacto";
  // Skeleton rows under the headers (placeholder headers too when `columnas` is still empty).
  loading?: boolean;
  // Fixed widths for the first column and the flow, to line up with the patient desk's service blocks.
  leadWidths?: boolean;
}) {
  const tRoot = useTranslations();
  const cols = useVisibleColumns(columnas);
  const rowPad = density === "compacto" ? "py-1" : "py-2";

  // Modal de post-acción ("Nueva cita" al marcar asistido) y candado del EHR: viven AQUÍ, no dentro
  // de FlujoAtencion (por fila) — la fila que acaba de avanzar puede quedar fuera del filtro de KPI
  // activo en el próximo refetch, lo que desmontaría un modal guardado en su estado local antes de
  // que la persona pudiera usarlo. Handoff HANDOFF-modal-proxima-cita-se-cierra-solo.md.
  const [postAccion, setPostAccion] = React.useState<PostAccionCtx | null>(null);
  const [ehrGate, setEhrGate] = React.useState<EhrGateCtx | null>(null);

  function renderCell(col: ColumnaEfectiva, fila: CitaFila) {
    // Paciente: avatar de iniciales + nombre (como el mockup).
    if (col.clave === "paciente") {
      const nombre = fila[col.clave] == null ? "" : String(fila[col.clave]);
      const iniciales = nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
      const pacienteId = (fila as { pacienteId?: unknown }).pacienteId;
      return (
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
            style={{ backgroundColor: avatarColor(nombre) }}
          >
            {iniciales || "?"}
          </span>
          <span className="font-medium">{titleCase(nombre)}</span>
          {/* Banderas de prioridad: se ven Y SE APLICAN aquí mismo, en Atención — pedido del dueño,
              07-oct-2026 — nunca como si fuera un diagnóstico escondido en la ficha. */}
          {pacienteId != null && <PriorityFlagsBadges patientId={String(pacienteId)} centroId={centroId} />}
        </div>
      );
    }
    // Columna reusable NOTIFICAR (campana): se decide por la COLUMNA (render.kind), NO por el binding.
    // Con columnas reusables (binding relativo @.acciones) dos columnas accion comparten binding, así que
    // mirar el binding abría el menú equivocado. El render dice QUÉ es; el binding solo dónde escribe.
    // Handoff HANDOFF-columnas-reusables-binding.
    if ((col.render as { kind?: string } | null)?.kind === "notificar") {
      return (
        <NotificarCell
          col={col}
          fila={fila}
          tablero={tablero}
          centroId={centroId}
          optionsByCol={optionsByCol}
          onRefresh={onRefresh}
        />
      );
    }
    // "Next appt" (render.kind="nextAppointment"): the date opens a popover that moves the next
    // appointment (or books one) with the return shortcuts. The render says what it is, not the binding.
    if ((col.render as { kind?: string } | null)?.kind === "nextAppointment") {
      const f = fila as { pacienteId?: unknown; medico__valor?: unknown };
      return (
        <NextAppointmentCell
          value={fila[col.clave]}
          patientId={f.pacienteId != null ? String(f.pacienteId) : undefined}
          doctorId={typeof f.medico__valor === "string" ? f.medico__valor : undefined}
          centroId={centroId}
          onChanged={onRefresh}
        />
      );
    }
    if (col.tipo === "accion") {
      return renderAccion?.(fila, col) ?? <Cell col={col} value={fila[col.clave]} />;
    }
    // Timed toggle (PRESENTE/EN CONSULTA/ASISTIDO): render.transition drives it.
    if (col.tipo === "toggle" && (col.render as Record<string, unknown> | null)?.transition && tablero) {
      return (
        <CeldaToggleHora
          tablero={tablero}
          entidadId={fila.id}
          estado={String(fila.estado ?? "")}
          col={col}
          value={fila[col.clave]}
          transiciones={transiciones ?? []}
          estados={estados ?? []}
          centroId={centroId}
          pacienteId={(fila as { pacienteId?: unknown }).pacienteId != null ? String((fila as { pacienteId?: unknown }).pacienteId) : undefined}
          allowedActions={readAllowedActions(fila)}
          onSaved={onRefresh}
          onEhrGate={setEhrGate}
        />
      );
    }
    // Icon toggle of a PATIENT flag (render.icon + writeBinding, sin transición):
    // p.ej. "testimonio" → paciente.esTestimonio. Reusable por cualquier flag.
    if (col.tipo === "toggle" && (col.render as Record<string, unknown> | null)?.writeBinding) {
      return (
        <CeldaToggleIcon col={col} fila={fila} centroId={centroId} onSaved={onRefresh} />
      );
    }
    if (col.tipo === "select" && col.editable && tablero) {
      return (
        <CeldaSelect
          tablero={tablero}
          entidadId={fila.id}
          columna={col.clave}
          value={fila[col.clave]}
          options={optionsByCol?.[col.clave] ?? []}
          centroId={centroId}
          etiqueta={col.label ?? (tRoot.has(col.labelKey) ? tRoot(col.labelKey) : col.clave)}
          clearable={!!(col.render as { clearable?: boolean } | null)?.clearable}
          onSaved={onRefresh}
        />
      );
    }
    // Columna de FACTURA (render.kind="factura", p. ej. "pago" de Atención): atajo a la factura de la
    // cita. Se pasa el citaId (= fila.id) para que la celda resuelva y abra el borrador. En otros
    // contextos (Cell sin fila) queda solo lectura.
    if ((col.render as { kind?: string } | null)?.kind === "factura") {
      return <FacturaCell value={fila[col.clave]} citaId={String(fila.id)} centroId={centroId} />;
    }
    // Columna de texto/número/hora editable SIN selector (p. ej. "record" en Atención, que llega
    // con editable:true pero no pasaba por ninguna rama de arriba): mismo endpoint que ya usan
    // select/toggle, mismo widget que ya usa la agenda del call-center (CeldaCita). Faltaba este
    // branch — por eso la celda se veía editable (editable:true del BE) pero nunca disparaba el
    // POST. Handoff HANDOFF-record-editable-en-consultas.md.
    if (col.editable && tablero) {
      return (
        <CeldaEditable
          tablero={tablero}
          entidadId={fila.id}
          columna={col.clave}
          tipo={col.tipo}
          value={fila[col.clave]}
          centroId={centroId}
          etiqueta={col.label ?? (tRoot.has(col.labelKey) ? tRoot(col.labelKey) : col.clave)}
          onChanged={onRefresh ?? (() => {})}
        />
      );
    }
    return <Cell col={col} value={fila[col.clave]} />;
  }

  // Encadenamiento CONFIGURABLE (dato): las columnas con el mismo `render.group`
  // se agrupan en una sola columna encadenada. El orden/dependencias salen de las
  // transiciones + orden de estados (en FlujoAtencion). Cero hardcode en el FE.
  const groups: BoardColumnGroup[] = [];
  for (const col of cols) {
    const groupName = (col.render as Record<string, unknown> | null)?.group as string | undefined;
    const last = groups[groups.length - 1];
    if (groupName && last && last.kind === "flow" && last.group === groupName) last.cols.push(col);
    else groups.push(groupName ? { kind: "flow", group: groupName, cols: [col] } : { kind: "col", col });
  }

  return (
    <>
    <div className="overflow-x-auto rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)]">
      {/* leadWidths (patient desk): headers and flow styled like its service blocks (small uppercase,
          left-aligned, «FLUJO», no coloured dots; the flow from the left). The agenda board keeps its look. */}
      <table className="w-full text-sm">
        <thead className={leadWidths ? undefined : "bg-muted/40 text-xs text-muted-foreground"}>
          <tr className={cn(leadWidths && "border-b text-left text-[11px] tracking-wide text-muted-foreground uppercase")}>
            {loading && groups.length === 0 && <BoardHeadSkeleton />}
            {groups.map((g, gi) =>
              g.kind === "flow" ? (
                <th
                  key={`flow-${gi}`}
                  className={cn("px-3 py-2 whitespace-nowrap", leadWidths ? "w-60 font-semibold" : "text-center font-medium")}
                >
                  {leadWidths ? tRoot("frontdesk.flujo") : tRoot("tableroBoard.flowTitle")}
                </th>
              ) : (
                <th
                  key={g.col.clave}
                  className={cn(
                    "px-3 py-2 text-left whitespace-nowrap",
                    leadWidths ? "font-semibold" : "font-medium",
                    leadWidths && gi === 0 && "w-52",
                  )}
                >
                  {(() => {
                    const c = leadWidths ? null : colColor(g.col);
                    return (
                      <span className="inline-flex items-center gap-1.5" style={c ? { color: c } : undefined}>
                        {c && <span className="inline-block size-1.5 rounded-full" style={{ backgroundColor: c }} />}
                        {/* Nombre propio del negocio (render.label) si lo hay; si no, la traducción. */}
                        {g.col.label ?? tRoot(g.col.labelKey)}
                      </span>
                    );
                  })()}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {loading && <BoardRowsSkeleton groups={groups} rowPad={rowPad} />}
          {!loading && filas.length === 0 && (
            <tr>
              <td colSpan={groups.length} className="px-3 py-6 text-center text-muted-foreground">
                {emptyLabel ?? "—"}
              </td>
            </tr>
          )}
          {filas.map((fila) => {
            const rowColor = estados?.find((e) => e.clave === String(fila.estado ?? ""))?.color ?? null;
            return (
              <tr key={fila.id} className="border-t transition-colors hover:bg-muted/40">
                {groups.map((g, gi) =>
                  g.kind === "flow" ? (
                    <td key={`flow-${gi}`} className={cn("px-3", rowPad, leadWidths && "[&>div]:justify-start")}>
                      <FlujoAtencion
                        tablero={tablero ?? ""}
                        fila={fila}
                        cols={g.cols}
                        transiciones={transiciones ?? []}
                        estados={estados ?? []}
                        centroId={centroId}
                        onSaved={onRefresh}
                        onPostAccion={setPostAccion}
                        onEhrGate={setEhrGate}
                      />
                    </td>
                  ) : (
                    <td
                      key={g.col.clave}
                      className={"px-3 whitespace-nowrap " + rowPad}
                      style={gi === 0 && rowColor ? { boxShadow: `inset 3px 0 0 ${rowColor}` } : undefined}
                    >
                      {renderCell(g.col, fila)}
                    </td>
                  ),
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <EhrGateHost gate={ehrGate} centroId={centroId} onClose={() => setEhrGate(null)} />
    {postAccion && (
      <PostAccionHost
        postAccion={postAccion.accion}
        render={postAccion.render}
        tablero={tablero ?? ""}
        fila={postAccion.fila}
        centroId={centroId}
        onClose={() => setPostAccion(null)}
        onSaved={onRefresh}
      />
    )}
    </>
  );
}
