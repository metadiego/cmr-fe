"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  repararSesion,
  type PendienteEntrega,
  type FrontdeskColumna,
  type FrontdeskFila,
  type Sesion,
} from "@/lib/api/frontdesk";
import type { Servicio } from "@/lib/api/servicios";
import { fmtHora, POSTACCION_PROGRAMAR, STAMP_FIELD } from "@/components/frontdesk/frontdesk-board.helpers";
import { requiredStateMet } from "@/lib/frontdesk/required-state";
import { planTransitionFields, type PendingCellValue, type TransitionField } from "@/lib/frontdesk/transition-fields";
import { editarCelda, ejecutarAccion, type Opcion, type Transicion } from "@/lib/api/tablero";
import { useCan } from "@/hooks/use-can";
import { usePersistenciaToast } from "@/hooks/use-persistencia-toast";
import { toastError } from "@/lib/api/errors";
import { datosFaltantesDe } from "@/lib/api/ehr-gate";
import { packageGateFrom } from "@/lib/frontdesk/package-gate";
import type { EhrGateCtx, PackageGateCtx } from "@/components/tablero/flujo-atencion";
import { PriorityFlagsBadges } from "@/components/clientes/priority-flags-badges";
import { SesionesCell } from "@/components/frontdesk/sesiones-cell";
import { MedicionCell } from "@/components/frontdesk/medicion-cell";
import { VialRemnantChips } from "@/components/frontdesk/vial-remnant-chip";
import { isRemnantVisit } from "@/lib/frontdesk/vial-remnant";
import { PatientVialLabel } from "@/components/frontdesk/patient-vial-label";
import { sessionRowStaged } from "@/lib/frontdesk/row-stages";
import { BEFORE_ARRIVAL, CANCELLED, groupIn, rowGroup } from "@/lib/lifecycle/stage-groups";
import { RowMenu } from "@/components/frontdesk/row-menu";
import { readAllowedActions, slugOffered } from "@/lib/lifecycle/allowed-actions";
import { flowStepIndex, sessionMenuOffered } from "@/lib/frontdesk/session-flow";
import { FilaSesionModales } from "@/components/frontdesk/fila-sesion-modales";
import { parseAcciones, type ReportAccion } from "@/lib/frontdesk/acciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useConfirm } from "@/components/kit/confirm-host";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StaffSelectItems } from "@/components/kit/staff-options";
import { currentByName, isSavedName } from "@/lib/pickers/works-here";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon, Notification03Icon, ShoppingCart01Icon } from "@hugeicons/core-free-icons";

// Fila de una sesión del frontdesk (extraída de frontdesk-board.tsx, que vivía sobre su propio
// límite de líneas — este componente por sí solo pasaba las 700). Incluye sus celdas, el flujo de
// pasos, el menú de acciones y los modales que solo ella usa (historial, compras, transferir
// tratamiento). Handoff: HANDOFF-banderas-de-prioridad-del-paciente.md (celda "paciente" ahora
// también deja ver/asignar/quitar banderas de prioridad, sin abrir la ficha).
const SIN_ASIGNAR = "__none__"; // Radix no admite value="" — handoff vaciar-recurso-asignado.
export function FilaSesion({
  fila,
  sesion,
  colsRender,
  flujoCols,
  flujo,
  pasosOcultos,
  transiciones,
  estadoDe,
  servicio,
  tablero,
  fecha,
  includedWith = null,
  optionsByCol,
  saldoDosis,
  centro,
  sinSaldo,
  canReparar,
  canCorregir = false,
  estados,
  onChanged,
  onProgramar,
  onEhrGate,
  onPackageGate,
  drawFromAllowedActions = false,
}: {
  fila: FrontdeskFila;
  sesion?: Sesion;
  colsRender: ({ kind: "col"; col: FrontdeskColumna } | { kind: "flujo" })[];
  flujoCols: FrontdeskColumna[];
  flujo: { clave: string; labelKey: string; color?: string | null; group?: string | null }[];
  pasosOcultos?: Set<string>; // paso.estado que no se pinta (sigue en flujo para curIdx/nextPos)
  transiciones: Transicion[];
  estadoDe: (clave: string) => { labelKey: string; color?: string | null } | undefined;
  servicio?: Servicio;
  tablero: string;
  fecha: string;
  /** Name of the OTHER service that includes this one (cmr-be #855), when this row's own, blank
   * session number is because of a live/attended visit of that service the same day — patient-desk
   * only; defaults off for the deprecated board and other callers that do not pass it. */
  includedWith?: string | null;
  optionsByCol: Record<string, Opcion[]>;
  saldoDosis: PendienteEntrega[];
  centro?: string;
  sinSaldo: boolean;
  canReparar: boolean;
  /** Corregir cita (handoff corregir-cita-agendada, #838); optional — default off, the deprecated
   * board and the secondary viewers do not opt in. */
  canCorregir?: boolean;
  estados: { clave: string; label: string }[];
  onChanged: () => void;
  onProgramar: (ctx: { pacienteId: string; pacienteNombre?: string; servicioId?: string }) => void;
  onEhrGate?: (ctx: EhrGateCtx) => void;
  onPackageGate?: (ctx: PackageGateCtx) => void;
  // Live Patient desk only (cmr-be 4a): steps and menu come from the row's `allowedActions` when it
  // carries them. Off by default, so the deprecated /boards/frontdesk keeps its own rule.
  drawFromAllowedActions?: boolean;
}) {
  const t = useTranslations("frontdesk");
  const tRoot = useTranslations();
  const { can } = useCan();
  const notifyPersistencia = usePersistenciaToast();
  const [busy, setBusy] = React.useState(false);
  const [pendientes, setPendientes] = React.useState<Record<string, PendingCellValue | undefined>>({}); // visible, unsaved cell values
  const [historialOpen, setHistorialOpen] = React.useState(false);
  const [comprasOpen, setComprasOpen] = React.useState(false);
  const [notificarCfg, setNotificarCfg] = React.useState<{ panel: string; seccion: string } | null>(null);
  // Reports del servicio (HILT/MLS o formatos genéricos): listados PLANOS en Acciones, cada uno abre su documento imprimible. Handoff HANDOFF-formato-laser-hilt-mls (§3).
  const reportsAcc = React.useMemo(() => (parseAcciones(servicio?.formActions).reports ?? []), [servicio]);
  const [formatoReport, setFormatoReport] = React.useState<ReportAccion | null>(null);
  // Reflejo OPTIMISTA local del select (por columna): muestra el valor elegido al instante, sin
  // esperar las 2 idas al servidor (guardar + refetch). Se limpia si la escritura falla.
  const [pendSelect, setPendSelect] = React.useState<Record<string, string>>({});
  // Cartel CENTRADO (no bloqueante) cuando elige una dosis que el paciente NO compró con dosis compradas
  // pendientes: guarda todo para confirmar/revertir sin recalcular. El dueño lo pidió a la vista, no un toast abajo. Handoff §1.
  const [dosisAviso, setDosisAviso] = React.useState<{
    clave: string;
    valor: string;
    etiqueta: string;
    prev: string;
    eligiendo: string;
    comprado: { nombre: string; n: number }[];
  } | null>(null);
  const confirm = useConfirm();
  // Verdad del flujo: el `estado` top-level que ahora manda el BE en cada fila (PR #195). Antes el FE lo
  // deducía de los sellos y pintaba ASISTIDO en filas que estaban en terapia; ya no se deduce.
  const estadoActual = String(fila.estado ?? fila.fd_estado ?? sesion?.status ?? "");
  // Decisions read the row's stage group (lifecycle 5d): the row's status with its session's stages.
  const filaStaged = sessionRowStaged(estadoActual, sesion);
  const grupoActual = rowGroup("therapy", filaStaged);
  const cancelada = groupIn("therapy", grupoActual, CANCELLED);
  const allowed = drawFromAllowedActions ? readAllowedActions(fila) : null;
  const offered = (slug: string | null) => !slug || slugOffered(slug, allowed) !== false; // no list: today's rule
  const pacienteNombre = String(fila.paciente ?? fila.fd_paciente ?? fila.fac_paciente ?? "");

  // Devuelve true SOLO si la acción tuvo éxito, así quien encadena un postAccion (p. ej. abrir "Programar
  // citas" tras Asistido) no lo dispara si falló (sesión caducada, requerido faltante) — antes `.then` corría
  // igual y parecía asistido sin haberlo hecho (QA-002). El error se avisa con un toast; sesión expirada → login.
  async function run(fn: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    try {
      await fn();
      onChanged();
      return true;
    } catch (err) {
      const faltantes = datosFaltantesDe(err);
      if (faltantes && sesion?.patientId && onEhrGate) {
        onEhrGate({ pacienteId: sesion.patientId, faltantes, onCompleted: () => void run(fn) });
        return false;
      }
      const gate = sesion?.patientId ? packageGateFrom(err, colsRender, optionsByCol, sesion.patientId, () => void run(fn)) : null;
      if (gate && onPackageGate) { onPackageGate(gate); return false; }
      toastError(err, tRoot);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Etiqueta humana de una columna para el toast de certificación (label propio → i18n → clave cruda).
  const etiquetaCol = (c: FrontdeskColumna): string =>
    (c as { label?: string | null }).label ?? (tRoot.has(c.labelKey) ? tRoot(c.labelKey) : c.clave);
  // Guardar una celda CERTIFICANDO: escribe y muestra el toast con lo que quedó en la base (verde) o el
  // motivo (rojo); onChanged() re-lee la fila, así una escritura fallida revierte sola a la verdad.
  // Handoff HANDOFF-toast-que-certifica-la-persistencia.
  async function guardarCelda(columna: string, valor: unknown, etiqueta?: string) {
    const { persistencia } = await editarCelda({ boardSlug: tablero, entityId: fila.id, column: columna, value: valor }, centro);
    notifyPersistencia(persistencia, etiqueta);
    return persistencia;
  }

  function celda(c: FrontdeskColumna) {
    const v = fila[c.clave];
    // Campana data-driven (columna fd_notificar): abre el modal para avisar al panel. panel/sección
    // salen del render de la columna (sin hardcode). Solo si hay sesión con paciente.
    const rk = (c.render as { kind?: string } | null)?.kind;
    // Nombre del paciente + sus banderas de prioridad (oxígeno, silla de ruedas…): se ven Y SE
    // APLICAN/QUITAN aquí mismo, en frente del paciente — pedido explícito del dueño, 07-oct-2026:
    // nunca como si fuera un diagnóstico escondido en la ficha. Mismo componente que la ficha del
    // paciente (su propio fetch del catálogo + de las banderas de ESTE paciente, un clic = un cambio).
    if (c.clave === "fd_paciente") {
      const nombre = v == null || v === "" ? "—" : String(v);
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{nombre}</span>
          {sesion?.patientId && <PriorityFlagsBadges patientId={sesion.patientId} centroId={centro} />}
        </span>
      );
    }
    // Carrito de compras (columna fd_compras, tipo accion): muestra las sesiones compradas EL DÍA DEL
    // TABLERO (número ya resuelto en la fila; null = celda en blanco, NUNCA "0") y al hacer clic abre el
    // historial completo de compras del paciente. El icono es clicable aunque no haya compras ese día.
    if (rk === "compras") {
      if (!sesion?.patientId) return <span className="text-muted-foreground">—</span>;
      const n = v == null || v === "" ? null : String(v);
      return (
        <button
          type="button"
          onClick={() => setComprasOpen(true)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm tabular-nums transition-colors hover:bg-muted"
          aria-label={t("compras.titulo")}
          title={t("compras.titulo")}
        >
          <HugeiconsIcon icon={ShoppingCart01Icon} className="size-4 text-muted-foreground" />
          {n != null && <span className="font-semibold">{n}</span>}
        </button>
      );
    }
    if (rk === "notificar") {
      if (!sesion?.patientId) return <span className="text-muted-foreground">—</span>;
      const rc = (c.render ?? {}) as { panel?: string; seccion?: string };
      return (
        <button
          type="button"
          onClick={() => setNotificarCfg({ panel: rc.panel ?? "enfermeria", seccion: rc.seccion ?? "" })}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={t("notificarAlPanel")}
          title={t("notificarAlPanel")}
        >
          <HugeiconsIcon icon={Notification03Icon} className="size-4" />
        </button>
      );
    }
    if (c.clave === "fd_estado") {
      const e = estadoDe(String(v ?? ""));
      return (
        <span className="inline-flex items-center gap-1.5">
          <Badge
            variant="secondary"
            className="gap-1.5 font-medium"
            style={e?.color ? { backgroundColor: `${e.color}22`, color: e.color } : undefined}
          >
            {e ? tRoot(e.labelKey) : String(v ?? "—")}
          </Badge>
          {sinSaldo && <Badge variant="destructive" className="text-[10px]">{t("sinSaldo")}</Badge>}
        </span>
      );
    }
    if (c.clave === "fd_sesiones") {
      // Vial services (cmr-be #700): a visit on the patient's remnant has no session number, and the row
      // shows what is left of the vial opened in their name. The unit comes from the dose column's render.
      const vial = servicio?.sessionUnit === "vial";
      const doseUnit = colsRender.map((x) => (x.kind === "col" ? (x.col.render as { writeBinding?: string; unidad?: string } | null) : null)).find((r) => r?.writeBinding === "sesion.doseAmount")?.unidad;
      const sinNumero = v == null || v === "";
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <SesionesCell
            display={
              isRemnantVisit(sesion, servicio?.sessionUnit)
                ? t("vial.remnantVisit")
                : sinNumero && includedWith
                  ? t("included.withService", { service: includedWith })
                  : sinNumero
                    ? "—"
                    : String(v)
            }
            servicio={servicio}
            pacienteId={sesion?.patientId}
            centro={centro}
            sessionId={sesion?.id}
            onChanged={onChanged}
          />
          {vial && sesion?.patientId && (
            <VialRemnantChips patientId={sesion.patientId} productId={servicio?.productId} unit={doseUnit} centro={centro} refreshKey={`${sesion.status}-${sesion.quantity}-${sesion.doseAmount}`} />
          )}
          {servicio?.oneVialPerPatient && sesion?.patientId && (
            <PatientVialLabel patientId={sesion.patientId} productId={servicio?.productId} unit={doseUnit} centro={centro} refreshKey={`${sesion.status}-${sesion.quantity}-${sesion.doseAmount}`} />
          )}
        </span>
      );
    }
    // Select editable (p. ej. DOSIS): opciones data-driven del grupo del servicio; escribe vía
    // editarCelda (writeBinding sesion.productoAplicadoId, evento auditable, PR #138).
    if (c.tipo === "select" && c.editable) {
      const ops = optionsByCol[c.clave] ?? [];
      // El board puede devolver el VALOR (id, p.ej. dosis) o el NOMBRE resuelto (p.ej. técnico
      // = tecnico.nombre). Se normaliza al `value` de la opción (matcheando por value O por label)
      // para que el Select (radix) lo muestre. `value` SIEMPRE definido (string "" si no hay) →
      // el Select queda SIEMPRE controlado (evita el bug uncontrolled↔controlled que lo dejaba EN
      // BLANCO al asignar en vivo). Verificado con logs 2026-07-23.
      // Preferir el VALOR crudo (`<col>__valor`, el id que persiste la entidad, p. ej. dosis→
      // productoAplicadoId) sobre el label (`<col>`), que puede venir null si el BE no resuelve el nombre.
      const rawVal = fila[`${c.clave}__valor`] ?? v;
      const raw = rawVal == null ? "" : String(rawVal);
      // A staff cell (not DOSIS) whose saved name is not among the options still shows it, through the
      // picker's `current` (lib/pickers/works-here.ts currentByName); picking that entry changes nothing.
      const savedCur = (c.render as { optionsSource?: string } | null)?.optionsSource === "productos_grupo" ? null : currentByName(ops, v == null ? raw : String(v));
      const delBoard = ops.find((o) => o.value === raw || o.label === raw)?.value ?? savedCur?.value ?? "";
      // El valor MOSTRADO: el optimista local si existe, si no el del board (normalizado a opción).
      const shown = pendSelect[c.clave] ?? delBoard;
      // DOSIS (optionsSource productos_grupo): enriquecer las opciones con el SALDO de ESTE paciente.
      // El id de la dosis (value de la opción) == productoId del sobre pendiente → se cruzan directo.
      // Compradas primero, con "— quedan N" (o "— sin saldo" si se agotó); el resto del catálogo va en
      // un grupo "Otras dosis" sin número. Nunca se esconde ni se bloquea una dosis. Contrato del handoff.
      const esDosis = (c.render as { optionsSource?: string } | null)?.optionsSource === "productos_grupo";
      const saldoMap = new Map<string, PendienteEntrega>();
      if (esDosis) for (const s of saldoDosis) if (s.productId) saldoMap.set(String(s.productId), s);
      const agotada = (val: string) => {
        const s = saldoMap.get(val);
        return !!s && Number(s.pendiente ?? 0) <= 0;
      };
      const etiquetaDosis = (o: Opcion) => {
        const s = saldoMap.get(o.value);
        if (!s) return o.label;
        const n = Number(s.pendiente ?? 0);
        return `${o.label} — ${n > 0 ? t("dosis.quedan", { n }) : t("dosis.sinSaldo")}`;
      };
      const compradas = esDosis ? ops.filter((o) => saldoMap.has(o.value)) : [];
      const otras = esDosis ? ops.filter((o) => !saldoMap.has(o.value)) : ops;
      const conSaldo = esDosis && compradas.length > 0;
      const shownOpt = ops.find((o) => o.value === shown);
      const label = shownOpt ? (esDosis ? etiquetaDosis(shownOpt) : shownOpt.label) : (raw || undefined);
      const reqEstado = (c.render as { requiereEstado?: string } | null)?.requiereEstado; // data-driven gate (lib/frontdesk/required-state.ts)
      const estadoNoCumplido = !requiredStateMet({ required: reqEstado, sessionStamp: reqEstado && STAMP_FIELD[reqEstado] ? sesion?.[STAMP_FIELD[reqEstado]] : null, row: filaStaged, rowStamp: reqEstado ? fila[reqEstado] : null });
      return (
        <Select
          value={shown}
          disabled={busy || cancelada || ops.length === 0 || estadoNoCumplido}
          onValueChange={(valor) => {
            if (isSavedName(valor)) return;
            if (valor === SIN_ASIGNAR) { setPendSelect((p) => ({ ...p, [c.clave]: "" })); run(() => guardarCelda(c.clave, null, etiquetaCol(c))); return; }
            setPendSelect((p) => ({ ...p, [c.clave]: valor })); // reflejo instantáneo
            // Eligió una dosis que el paciente NO compró teniendo compradas pendientes → cartel CENTRADO,
            // no bloqueante (§1). Reflejamos la elección mientras decide y DIFERIMOS la escritura al confirmar.
            if (esDosis && conSaldo && !saldoMap.has(valor)) {
              setDosisAviso({
                clave: c.clave,
                valor,
                etiqueta: etiquetaCol(c),
                prev: shown,
                eligiendo: ops.find((o) => o.value === valor)?.label ?? valor,
                comprado: compradas.map((o) => ({
                  nombre: o.label,
                  n: Number(saldoMap.get(o.value)?.pendiente ?? 0),
                })),
              });
              return;
            }
            // Dosis agotada: NO bloquear (lo decidió el dueño) — avisar que se aplicará en negativo.
            if (esDosis && agotada(valor)) toast.warning(t("dosis.avisoSinSaldo"));
            run(async () => {
              try {
                return await guardarCelda(c.clave, valor, etiquetaCol(c));
              } catch (e) {
                // Si falla la escritura, revierte el reflejo optimista.
                setPendSelect((p) => {
                  const n = { ...p };
                  delete n[c.clave];
                  return n;
                });
                throw e;
              }
            });
          }}
        >
          <SelectTrigger size="sm" className="h-8 w-40">
            <SelectValue placeholder={ops.length ? t("elegir") : t("sinOpciones")}>{label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(c.render as { clearable?: boolean } | null)?.clearable && <SelectItem value={SIN_ASIGNAR}>{t("sinAsignar")}</SelectItem>}
            {conSaldo ? (
              <>
                {/* Las dosis que compró, primero, con su saldo. */}
                {compradas.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{etiquetaDosis(o)}</SelectItem>
                ))}
                {/* El resto del catálogo, en un grupo aparte y sin número (se pueden elegir igual). */}
                {otras.length > 0 && (
                  <>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>{t("dosis.otras")}</SelectLabel>
                      {otras.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectGroup>
                  </>
                )}
              </>
            ) : (
              <StaffSelectItems
                items={ops}
                value={(o) => o.value}
                label={(o) => o.label}
                afterOtherItems={!!(c.render as { clearable?: boolean } | null)?.clearable}
                current={savedCur}
              />
            )}
          </SelectContent>
        </Select>
      );
    }
    if (c.tipo === "medicion" && c.render) {
      return (
        <MedicionCell
          col={c} sesion={sesion} rowValue={v}
          sessionId={sesion?.id} centroId={centro}
          disabled={busy || cancelada}
          onSave={(valor) => run(() => guardarCelda(c.clave, valor, etiquetaCol(c)))}
          onPending={(dato, valor) => setPendientes((p) => (p[dato]?.value === (valor ?? undefined) ? p : { ...p, [dato]: valor == null ? undefined : { column: c.clave, value: valor, label: etiquetaCol(c) } }))}
        />
      );
    }
    // Toggle SUELTO (sin group): badge HH:MM si está sellado; si no, botón que dispara su transición
    // (render.transition). Los agrupados no llegan aquí (colapsan en el Flujo).
    if (c.tipo === "toggle") {
      const r = (c.render ?? {}) as { transition?: string; labelKey?: string };
      const stamp = (v as string | null) ?? null;
      if (cancelada) return <span className="text-xs text-muted-foreground">—</span>;
      if (stamp) {
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-success px-2 py-0.5 text-[11px] font-semibold text-success-foreground">
            <HugeiconsIcon icon={Tick02Icon} className="size-3" />
            {fmtHora(stamp)}
          </span>
        );
      }
      return (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          className="h-6 rounded-full px-2 text-[11px]"
          onClick={() =>
            // Vía CANÓNICA del builder: POST /tablero/accion (la entidad es implícita en el tablero;
            // acepta claves reusadas de Atención como 'consulta'/'atender').
            run(() => ejecutarAccion({ boardSlug: tablero, entityId: fila.id, action: r.transition ?? c.clave }, centro))
          }
        >
          {tRoot(r.labelKey ?? c.labelKey)}
        </Button>
      );
    }
    // Texto editable con DATALIST (render.datalist + optionsSource, p. ej. fd_protocolo): input con
    // sugerencias del endpoint PERO texto libre permitido (un valor nuevo es válido). Guarda al blur/Enter
    // vía editarCelda; la lista de opciones crece sola con el uso. Contrato: HANDOFF-columna-datalist-protocolo.
    if (c.tipo === "texto" && c.editable && (c.render as { datalist?: boolean } | null)?.datalist) {
      const r = (c.render ?? {}) as { placeholder?: string };
      const ops = optionsByCol[c.clave] ?? [];
      const listId = `dl-${c.clave}-${fila.id}`;
      const actualRaw = v == null ? "" : String(v);
      const guardar = (valor: string) => {
        const nuevo = valor.trim();
        if (nuevo === actualRaw) return; // sin cambios
        setPendSelect((p) => ({ ...p, [c.clave]: nuevo }));
        run(async () => {
          try {
            return await guardarCelda(c.clave, nuevo, etiquetaCol(c));
          } catch (e) {
            setPendSelect((p) => { const n = { ...p }; delete n[c.clave]; return n; });
            throw e;
          }
        });
      };
      return (
        <>
          <Input
            list={listId}
            defaultValue={pendSelect[c.clave] ?? actualRaw}
            placeholder={r.placeholder ?? t("elegir")}
            disabled={busy || cancelada}
            className="h-8 w-44"
            onBlur={(e) => guardar(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
          />
          <datalist id={listId}>
            {ops.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </datalist>
        </>
      );
    }
    return <span>{v == null || v === "" ? "—" : String(v)}</span>;
  }

  // Pasos del flujo: PREFERIR los toggles agrupados del BE (render.group + transition + valor=sello en la
  // fila, PR paridad-Atención); fallback a estados∩transiciones + entidad unida (tableros sin toggles).
  const pasos = flujoCols.length
    ? flujoCols.map((c, i) => {
        const r = (c.render ?? {}) as { transition?: string; labelKey?: string; postAccion?: string; revert?: string; color?: string };
        const trans = r.transition ?? c.clave;
        return {
          key: trans,
          estado: c.clave, // estado destino (clave de la columna) → matchea formAcciones.campos[].en
          // Etiqueta: la del ESTADO del flujo (Presente/En terapia/Asistido) — en frontdesk todo es
          // terapia; "consulta" es de Atención (médicos). Fallback a la etiqueta de la columna.
          labelKey: flujo[i]?.labelKey ?? r.labelKey ?? c.labelKey,
          // Color del paso (data-driven). Prioridad: color EXPLÍCITO de la columna (`c.color`, configurable
          // por API cuando el BE lo persista/exponga) → render.color → color del estado del flujo por
          // orden (flujo[i]) → por clave/transición. Evita el gris con el desajuste en_consulta/en_terapia.
          color: (c as { color?: string | null }).color ?? r.color ?? flujo[i]?.color ?? estadoDe(c.clave)?.color ?? estadoDe(trans)?.color ?? null,
          stamp: (fila[c.clave] as string | null) ?? null,
          postAccion: r.postAccion ?? null, // data-driven: qué abrir tras la acción (p. ej. programar citas)
          // Reversa data-driven del MISMO board: clave de acción para deshacer este sello (p. ej.
          // desasistir → devolver consumo). El BE la declara en el render de la columna, igual que
          // `transition` para el avance. Si no la declara, el sello no es reversible (no hay afordancia).
          revert: r.revert ?? null,
        };
      })
    : flujo.map((p) => ({
        key: p.clave,
        estado: p.clave,
        labelKey: p.labelKey,
        color: p.color ?? null,
        stamp: sesion ? ((sesion[STAMP_FIELD[p.clave]] as string | null) ?? null) : null,
        postAccion: null as string | null,
        revert: null as string | null,
      }));

  // Acciones de MENÚ data-driven: transiciones que aplican desde el estado actual y que NO son parte del
  // flujo (avance/reversa ya viven en los pills) ni el Cancelar dedicado. Aquí cae `reactivar` desde
  // 'cancelada' (segunda oportunidad, PR #195): el FE la pinta sola sin hardcode. RBAC = BE (permiso).
  const pasoKeys = new Set<string>();
  for (const p of pasos) {
    pasoKeys.add(p.key);
    if (p.revert) pasoKeys.add(p.revert);
  }
  const accionesMenu = transiciones
    .filter(
      (tr) =>
        tr.active !== false &&
        // Solo transiciones SIN payload extra: el menú plano no recoge formularios. Esto excluye el
        // cancelar/anular dedicado (que exige `motivo` → tiene su propio diálogo) sin hardcodear su nombre,
        // y deja pasar recuperaciones como `reactivar`. `requiere`/`desdeEstados` pueden venir NULL del BE
        // (p. ej. reactivar.requiere=null) → coerción a arreglo antes de leer .length/.includes (sin
        // asumir el shape del BE; evita el crash "Cannot read properties of null (reading 'length')").
        (tr.formFields?.length ?? 0) === 0 &&
        !pasoKeys.has(tr.slug) &&
        sessionMenuOffered(tr, grupoActual, allowed, can), // by group and door slug (lib/frontdesk/session-flow)
    )
    .map((tr) => ({
      clave: tr.slug,
      label: tr.labelKey && tRoot.has(tr.labelKey) ? tRoot(tr.labelKey) : (t.has(tr.slug) ? t(tr.slug) : tr.slug),
      confirmar: tr.requiresConfirmation, from: tr.fromStatuses,
    }));

  // Required fields per service (data-driven, servicio.formActions), e.g. areas to attend. Filled = session
  // data or a row select; a value visible but unsaved in its cell (pendientes) is saved before the
  // transition instead of blocking it (lib/frontdesk/transition-fields.ts).
  const camposReq = ((servicio as { formActions?: { campos?: TransitionField[] } } | undefined)?.formActions?.campos ?? []);
  const planPara = (estado: string) => planTransitionFields(camposReq, estado, (sesion?.data as Record<string, unknown> | null | undefined) ?? {}, fila, pendientes);
  const etiquetaCampo = (c: TransitionField) => (c.labelKey && tRoot.has(c.labelKey) ? tRoot(c.labelKey) : c.clave);

  // Flujo estilo AP-Board: por paso, un pill (hora si está sellado; acción si es el siguiente; punto si
  // futuro) coloreado por el estado, con la ETIQUETA del estado debajo, y conectores entre pasos.
  // Se muestra SIEMPRE, también en CANCELADA (sus sellos son historia): en cancelada no hay paso
  // accionable ni deshacer, solo se ven las horas ya selladas y puntos grises. (Regresión del commit
  // 7310358 que pintaba "—"; restaurado.)
  // Paso accionable = el SIGUIENTE según el `estado` del BE (handoff §2), NO deducido de los sellos. Se
  // ubica el estado actual en la secuencia del flujo (`flujo`, orden presente→en_terapia→asistido) y el
  // punteado va en la posición siguiente. `pasos[i]` corresponde a `flujo[i]` por construcción, así que la
  // posición sirve de índice de `pasos`. NO se usa la clave de transición de la columna para decidir el
  // siguiente: en frontdesk esas claves son reusadas de Atención ('consulta'/'atender') y no casan con las
  // claves de la definición ('en_terapia'/'asistido'); la posición por estado es la señal fiable.
  //   upcoming/'' (pre-flujo) → primer paso · asistido (último) → ninguno · cancelada → ninguno ·
  //   estado fuera del flujo (terminal desconocido) → ninguno (no ofrece 'Presente' por error).
  const curIdx = flowStepIndex(flujo, grupoActual); // the step of the session's stage group
  const preFlujo = curIdx === -1 && (estadoActual === "" || groupIn("therapy", grupoActual, BEFORE_ARRIVAL.therapy));
  const nextPos = cancelada ? -1 : preFlujo ? 0 : curIdx >= 0 && curIdx + 1 < flujo.length ? curIdx + 1 : -1;
  // Solo si la posición cae dentro de `pasos` (guarda ante un eventual desajuste flujo/columnas del BE).
  const nextIdx = nextPos >= 0 && nextPos < pasos.length ? nextPos : -1;
  const flujoCell = (
    <div className="flex items-start gap-0">
      {pasos.map((paso, i) => {
        const hecho = !!paso.stamp;
        const siguiente = i === nextIdx && offered(paso.key); // actionable now (never cancelled; listed, with allowedActions)
        const plan = siguiente ? planPara(paso.estado) : null;
        const faltan = plan ? plan.missing.map(etiquetaCampo) : [];
        const bloqueadoPorCampos = siguiente && faltan.length > 0;
        const esUltimoHecho = hecho && !(pasos[i + 1] && pasos[i + 1].stamp);
        const reversa = esUltimoHecho && offered(paso.revert) ? paso.revert : null;
        const puedeDeshacer = !!reversa && !busy && !cancelada;
        const col = paso.color ?? undefined;
        const avanzar = () => {
          if (bloqueadoPorCampos) { toast.warning(t("faltanCampos", { campos: faltan.join(", ") })); return; }
          run(async () => {
            for (const v of plan?.toSave ?? []) await guardarCelda(v.column, v.value, v.label); // visible proposal first
            return ejecutarAccion({ boardSlug: tablero, entityId: fila.id, action: paso.key }, centro);
          }).then((ok) => {
            // Solo tras un avance EXITOSO se dispara el postAccion (p. ej. abrir "Programar citas"); si
            // falló, ya se mostró el toast de error y NO se simula que la acción ocurrió.
            if (ok && paso.postAccion === POSTACCION_PROGRAMAR && sesion?.patientId) {
              onProgramar({ pacienteId: sesion.patientId, pacienteNombre, servicioId: servicio?.id });
            }
          });
        };
        const deshacer = async () => { // blocking confirm: a hasty click on a toast action once lost a real attendance (06-nov-2026)
          if (!puedeDeshacer || !reversa) return;
          if (await confirm({ title: t("deshacerPregunta", { paso: tRoot(paso.labelKey) }), description: t("deshacerAviso"), confirmLabel: t("deshacer") }))
            run(() => ejecutarAccion({ boardSlug: tablero, entityId: fila.id, action: reversa }, centro));
        };
        if (pasosOcultos?.has(paso.estado)) return hecho && puedeDeshacer ? <button key={paso.key} type="button" onClick={deshacer} className="mt-1 mr-2 shrink-0 self-start rounded-md border border-dashed px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground">{t("removeStep", { step: tRoot(paso.labelKey) })}</button> : null; // hidden per-row step (patient desk): still undoable, per service
        return (
          <React.Fragment key={paso.key}>
            {i > 0 && !pasos.slice(0, i).every((p) => pasosOcultos?.has(p.estado)) && <span className="mt-3 h-px w-4 shrink-0" style={{ backgroundColor: hecho && col ? col : "var(--border)" }} aria-hidden />}
            <div className="flex min-w-16 flex-col items-center gap-1">
              {hecho ? (
                <button
                  type="button"
                  disabled={!puedeDeshacer}
                  onClick={deshacer}
                  title={puedeDeshacer ? t("deshacerPregunta", { paso: tRoot(paso.labelKey) }) : tRoot(paso.labelKey)}
                  className={"inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums " + (puedeDeshacer ? "cursor-pointer" : "cursor-default")}
                  style={col ? { backgroundColor: col, color: "#fff" } : undefined}
                >
                  <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                  {fmtHora(paso.stamp)}
                </button>
              ) : siguiente ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={avanzar}
                  title={faltan.length > 0 ? t("faltanCampos", { campos: faltan.join(", ") }) : tRoot(paso.labelKey)}
                  className="inline-flex items-center rounded-full border-2 border-dashed px-2.5 py-1 text-[11px] font-semibold"
                  style={col ? { borderColor: col, color: col } : undefined}
                >
                  {tRoot(paso.labelKey)}
                </button>
              ) : (
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden>·</span>
              )}
              <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{tRoot(paso.labelKey)}</span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <tr className={"hover:bg-muted/30 " + (cancelada ? "opacity-50" : "")}>
      {colsRender.map((item, i) =>
        item.kind === "flujo" ? (
          <td key={`flujo-${i}`} className="px-3 py-2">{flujoCell}</td>
        ) : (
          <td key={item.col.clave} className="px-3 py-2">{celda(item.col)}</td>
        ),
      )}
      <td className="px-3 py-2 text-right">
        <RowMenu
          allowedActions={allowed}
          disabled={busy}
          cancelada={cancelada}
          canReparar={canReparar}
          canCorregir={canCorregir}
          estados={estados}
          conHistorial={!!sesion?.patientId}
          onHistorial={() => setHistorialOpen(true)}
          reports={sesion?.patientId ? reportsAcc.map((r) => ({ id: r.id, label: r.labelKey && tRoot.has(r.labelKey) ? tRoot(r.labelKey) : (r.name ?? r.id) })) : []}
          onReport={(id) => { const r = reportsAcc.find((x) => x.id === id); if (r) setFormatoReport(r); }}
          accionesMenu={accionesMenu}
          onAccion={(clave) => run(() => ejecutarAccion({ boardSlug: tablero, entityId: fila.id, action: clave }, centro))}
          onProgramar={sesion?.patientId ? () => onProgramar({ pacienteId: sesion.patientId!, pacienteNombre, servicioId: servicio?.id }) : undefined}
          day={{ sessionId: fila.id, row: filaStaged, patientId: sesion?.patientId, date: sesion?.date, centerId: centro }}
          onDone={onChanged}
          onReparar={(payload) => run(() => repararSesion(fila.id, payload, centro))}
          sessionNumber={"fd_sesiones" in fila ? { shown: String(fila["fd_sesiones"] ?? "—") } : undefined}
        />
        <FilaSesionModales
          fila={fila}
          sesion={sesion}
          servicio={servicio}
          centro={centro}
          fecha={fecha}
          pacienteNombre={pacienteNombre}
          optionsByCol={optionsByCol}
          run={run}
          guardarCelda={guardarCelda}
          onApplied={onChanged}
          historialOpen={historialOpen}
          setHistorialOpen={setHistorialOpen}
          comprasOpen={comprasOpen}
          setComprasOpen={setComprasOpen}
          formatoReport={formatoReport}
          setFormatoReport={setFormatoReport}
          notificarCfg={notificarCfg}
          setNotificarCfg={setNotificarCfg}
          dosisAviso={dosisAviso}
          setDosisAviso={setDosisAviso}
          setPendSelect={setPendSelect}
        />
      </td>
    </tr>
  );
}
