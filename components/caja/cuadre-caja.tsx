"use client";

import { myStaffId } from "@/lib/auth/who-did-it";
import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  abrirCuadre,
  cerrarCuadre,
  contarCuadre,
  enviarCuadreEmail,
  getCajeros,
  getCuadre,
  getDenominaciones,
  getGruposMetodoPago,
  getReporteDia,
  listarCuadres,
  type Cajero,
  type GrupoMetodoPago,
  type CajaDivision,
  type CuadreConItems,
  type CuadreCaja as CuadreRow,
  type Denominacion,
  type ReporteDia,
} from "@/lib/api/caja";
import { apiErrorMessage } from "@/lib/api/errors";
import { toCsv } from "@/lib/caja/export";
import { todayPR } from "@/lib/format/fecha";
import { totalConteo, estadoCuadreVivo, diferenciaCaja, subtotalesTarjeta as calcSubtotalesTarjeta } from "@/lib/caja/totales";
import { useResource } from "@/hooks/use-resource";
import { useCentroGate } from "@/hooks/use-centro-gate";
import { useMe } from "@/hooks/use-me";
import { useCan } from "@/hooks/use-can";
import { useCashCountAutosave } from "@/hooks/use-cash-count-autosave";
import { consolidatedCount } from "@/lib/caja/consolidated-count";
import { ConsolidatedCountBar } from "@/components/caja/consolidated-count-bar";
import { CashEmailPanel } from "@/components/caja/cash-email-panel";
import { CashSignOffPanel, useCashSignOff } from "@/components/caja/cash-sign-off";
import { figuresOfReport, SIGN_AS_SUPERVISOR } from "@/lib/caja/sign-off";
import { resolveCashierSiblings } from "@/lib/caja/cash-signoff-siblings";
import { CentroPicker } from "@/components/facturacion/centro-picker";
import { ConteoDenominaciones } from "@/components/caja/conteo-denominaciones";
import { ResumenPagos } from "@/components/caja/resumen-pagos";
import { DesgloseCajeros } from "@/components/caja/desglose-cajeros";
import { OtherDivisionHint } from "@/components/caja/other-division-hint";
import { FacturasPendientes } from "@/components/caja/facturas-pendientes";
import { CuadreDetalle } from "@/components/caja/cuadre-detalle";
import { CuadreAttachments, CuadreAttachmentsOverview } from "@/components/caja/cuadre-attachments";
import { CuadreScopeSelector } from "@/components/caja/cuadre-scope-selector";
import { CuadreCajaSkeleton } from "@/components/caja/cuadre-caja-skeleton";
import { useCashCloseEnabled } from "@/components/configuracion/cash-close-setting";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

// Default de INTERFAZ del Inicio (fondo de apertura). Acordado con el BE (PR #120): dato del FE,
// el backend NO lo hardcodea. Configurable a futuro por centro si el negocio lo pide.
const DEFAULT_INICIO = 50;

// Alcance del cuadre: cajero fijo en sí mismo; gerencia elige consolidado o un cajero.
type Scope = "self" | "consolidated" | `user:${string}`;
function scopeUsuarioId(s: Scope): string | null | undefined {
  if (s === "self") return undefined; // el BE resuelve al propio usuario
  if (s === "consolidated") return null; // consolidado (todos)
  return s.slice("user:".length);
}

// Cuadre de Caja por DIVISIÓN (destino fijo: consulta | general, NUNCA mezclados). Multi-tenant
// por el gate de centro; RBAC cosmético para cerrar. See docs/specs/2026-07-20-cuadre-caja-design.md.
export function CuadreCaja({ division }: { division: CajaDivision }) {
  const t = useTranslations("caja");
  const gate = useCentroGate();
  const meState = useMe();
  const { can } = useCan();

  const me = meState.kind === "ok" ? meState.me : null;
  // Ver el consolidado y la caja de cualquier otro cajero: permiso `caja.ver_todos` (RBAC puro, ya
  // no una lista fija de roles) — `can()` ya resuelve `true` para master. PR #414 (cmr-be) lo
  // concede a Administrador/Gerente/Facturación/Facturador consulta/Solo lectura al desplegar.
  // Handoff HANDOFF-caja-ver-todos.md.
  const isGerencia = can("caja.ver_todos");
  const canCerrar = can("caja.cerrar");
  // Editar fechas ANTERIORES está bloqueado por defecto (seguridad); lo habilita el permiso
  // `caja.retroactivo` (RBAC puro, data-driven — ya no colgado de isGerencia/caja.ver_todos).
  const puedeRetroactivo = can("caja.retroactivo");
  // `todayPR()`, NO `new Date().toISOString()`: esta última da el día en UTC, que ya es "mañana" en
  // Puerto Rico después de las 8pm AST (bug real, 05-nov-2026, encontrado al armar el cuadre total
  // — ver lib/format/fecha.ts).
  const hoy = React.useMemo(() => todayPR(), []);
  const [fecha, setFecha] = React.useState(hoy);
  const [scope, setScope] = React.useState<Scope | null>(null);
  const [filterSlot, setFilterSlot] = React.useState<HTMLDivElement | null>(null);
  const effScope: Scope = scope ?? (isGerencia ? "consolidated" : "self");

  const loadingGate = gate.cargando || meState.kind === "loading";
  if (!loadingGate && gate.sinCentro) {
    return (
      <Shell division={division}>
        <p className="text-sm text-muted-foreground">{t("sinCentro")}</p>
      </Shell>
    );
  }
  if (!loadingGate && gate.necesitaPicker) {
    return (
      <Shell division={division}>
        <CentroPicker centros={gate.centros} onPick={gate.pick} />
      </Shell>
    );
  }

  return (
    <Shell division={division}>
      {/* Filters on ONE row: the date, then the cashier selector (gerencia), which the editor below
          renders into `filterSlot` because it needs that day's cashier list. */}
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="caja-fecha" className="text-sm text-muted-foreground">
            {t("date")}
          </Label>
          <DatePicker
            id="caja-fecha"
            value={fecha}
            max={hoy}
            onChange={(v) => setFecha(v || hoy)}
            className="h-9 w-40"
          />
        </div>
        <div ref={setFilterSlot} className="contents" />
      </div>

      {/* While the centre gate / profile resolve, the date row is already real and the editor area
          shows its skeleton. Permissions arrive with the profile, so until then it is the cashier layout. */}
      {!loadingGate && <OtherDivisionHint division={division} fecha={fecha} meId={myStaffId(me)} />}
      {loadingGate ? (
        <CuadreCajaSkeleton isGerencia={isGerencia} esConsolidado={effScope === "consolidated"} filterSlot={filterSlot} />
      ) : (
        <Loader
          filterSlot={filterSlot}
          key={`${division}:${effScope}:${gate.centro}:${fecha}`}
          division={division}
          fecha={fecha}
          esHoy={fecha === hoy}
          scope={effScope}
          setScope={setScope}
          isGerencia={isGerencia}
          puedeRetroactivo={puedeRetroactivo}
          meId={myStaffId(me)}
          canCerrar={canCerrar}
          canSignSupervisor={can(SIGN_AS_SUPERVISOR)}
          centro={gate.centro}
          centroNombre={gate.centroNombre}
        />
      )}
    </Shell>
  );
}

// No center pill here: the center is the one chosen in the app header's center selector.
function Shell({ division, children }: { division: CajaDivision; children: React.ReactNode }) {
  const t = useTranslations("caja");
  return (
    <PageContainer>
      <PageHeader title={<>{t("title")} — {t(`division.${division}`)}</>} description={t("help")} />
      {children}
    </PageContainer>
  );
}

type LoaderProps = {
  division: CajaDivision;
  fecha: string;
  esHoy: boolean;
  scope: Scope;
  setScope: (s: Scope) => void;
  isGerencia: boolean;
  puedeRetroactivo: boolean;
  meId: string | null;
  canCerrar: boolean;
  /** Signing as manager has its own permission: every cash role holds caja.ver_todos, billers included. */
  canSignSupervisor: boolean;
  centro?: string;
  centroNombre?: string;
  /** The date row's slot: the cashier selector renders there, on the same line as the date. */
  filterSlot?: HTMLElement | null;
};

// Carga el reporte del día + denominaciones + los cuadres de esa (fecha × división). Para un cajero
// concreto prellena su cuadre (conteo/inicio); para el CONSOLIDADO trae TODOS los cuadres para unir
// (sumar) el efectivo contado y el fondo de cada cajero.
function Loader(props: LoaderProps) {
  const { division, fecha, scope, isGerencia } = props;
  const usuarioId = scopeUsuarioId(scope);
  const esConsolidado = usuarioId === null;
  const usuarioIdParam = usuarioId ?? undefined;

  const bundle = useResource(async () => {
    const [reporte, denoms, lista, cajeros, grupos] = await Promise.all([
      getReporteDia(fecha, division, usuarioId),
      getDenominaciones(),
      listarCuadres({ fecha, division, usuarioId: usuarioIdParam }),
      // Cajeros del selector, acotados a quien cobró esta (fecha × división) o tiene cuadre ese día
      // (BE PR #439, 16-oct-2026): antes traía el roster COMPLETO del centro, obligando a buscar
      // entre decenas de nombres para un día con 2 cajeros reales. Solo gerencia lo necesita.
      isGerencia ? getCajeros(undefined, fecha, division) : Promise.resolve([] as Cajero[]),
      // Grupos configurables de método de pago (para subtotales informativos, p.ej. visa_mc).
      getGruposMetodoPago(),
    ]);
    // One cashier: their cuadre. Consolidated: every cuadre — the manager's own count (userId null)
    // wins, else the sum of the cashiers' (lib/caja/consolidated-count.ts).
    const found = esConsolidado ? null : lista[0];
    const detalles = esConsolidado ? await Promise.all(lista.map((c) => getCuadre(c.id))) : found ? [await getCuadre(found.id)] : [];
    const cc = consolidatedCount(detalles);
    const cuadre = esConsolidado ? cc.manager : (detalles[0] ?? null);
    const conteoInicial = cc.initial;
    return { reporte, denoms, cuadre, conteoInicial, conteoSuma: cc.sum, managerCounted: cc.managerCounted, cuadres: lista, cajeros, grupos };
  }, []);

  if (bundle.state.kind === "loading")
    return <CuadreCajaSkeleton isGerencia={isGerencia} esConsolidado={esConsolidado} filterSlot={props.filterSlot} />;
  if (bundle.state.kind !== "ok")
    return <p className="text-sm text-destructive">{bundle.state.message}</p>;

  const { reporte, denoms, cuadre, conteoInicial, conteoSuma, managerCounted, cuadres, cajeros, grupos } = bundle.state.data;
  return (
    <Editor
      // Stable: the first autosave creates the cuadre (null → id) and a remount would drop keystrokes.
      key="editor"
      {...props}
      reporte={reporte}
      denoms={denoms}
      cuadreInicial={cuadre}
      conteoInicial={conteoInicial}
      conteoSuma={conteoSuma}
      managerCounted={managerCounted}
      cuadres={cuadres}
      cajeros={cajeros}
      grupos={grupos}
      // Silent after closing: the closed cuadre replaces the open one in place, no skeleton flash.
      onReload={bundle.refresh}
    />
  );
}

function Editor({
  division,
  fecha,
  esHoy,
  scope,
  setScope,
  isGerencia,
  puedeRetroactivo,
  meId,
  canCerrar,
  canSignSupervisor,
  centro,
  centroNombre,
  filterSlot,
  reporte,
  denoms,
  cuadreInicial,
  conteoInicial,
  conteoSuma,
  managerCounted,
  cuadres,
  cajeros,
  grupos,
  onReload,
}: LoaderProps & {
  reporte: ReporteDia;
  denoms: Denominacion[];
  cuadreInicial: CuadreConItems | null;
  conteoInicial: Record<string, number>;
  conteoSuma: Record<string, number>;
  managerCounted: boolean;
  cuadres: CuadreRow[];
  cajeros: Cajero[];
  grupos: GrupoMetodoPago[];
  onReload: () => void;
}) {
  const t = useTranslations("caja");

  const usuarioId = scopeUsuarioId(scope);
  const esConsolidado = usuarioId === null;
  const cerrado = cuadreInicial?.status === "cerrado";
  const closeEnabled = useCashCloseEnabled(centro); // BE #575: the center can turn the close off
  // Counting: not closed, today (or caja.retroactivo), and a concrete cashier — or the consolidated,
  // only for caja.ver_todos once the manager chose to do ONE count (else it is the read-only sum).
  const [managerCounting, setManagerCounting] = React.useState(managerCounted);
  const puedeContarDia = !cerrado && (esHoy || puedeRetroactivo);
  const contarHabilitado = puedeContarDia && (!esConsolidado || (isGerencia && managerCounting));

  // Conteo inicial: en un cajero = su conteo; en consolidado = la UNIÓN (Σ) de todos (solo lectura).
  const [conteo, setConteo] = React.useState<Record<string, number>>(() => ({ ...conteoInicial }));
  // Un cuadre ABIERTO con $0 guardado es casi siempre un olvido (caso real, Caguas 15-oct-2026):
  // mientras sigue abierto se sugiere 50; CERRADO respeta el número tal cual se cerró.
  const [inicioStr, setInicioStr] = React.useState<string>(
    String(cerrado ? (cuadreInicial?.declaredPettyCash ?? DEFAULT_INICIO) : cuadreInicial?.declaredPettyCash || DEFAULT_INICIO),
  );
  // Persistido por el BE (PR #438, `pettyCashApplies`): seedea del cuadre ya abierto, igual que
  // `inicioStr` seedea de `declaredPettyCash` — así un cuadre retomado conserva lo que ya se guardó,
  // en vez de volver siempre a "aplica" por defecto.
  const [aplicarInicio, setAplicarInicio] = React.useState(
    cuadreInicial?.pettyCashApplies ?? true,
  );
  const [procesando, setProcesando] = React.useState(false);
  // The Inicio input is saved as typed; «Aplica» travels apart without zeroing it (see procesarCierre).
  const openPayload = { division, userId: usuarioId, date: fecha, declaredPettyCash: esConsolidado ? 0 : Math.max(0, Number(inicioStr) || 0), pettyCashApplies: !esConsolidado && aplicarInicio }; // consolidated Inicio = the cashiers' funds
  const autosave = useCashCountAutosave(contarHabilitado, openPayload, conteo, onReload);

  // Conteo/inicio por cajero (de los cuadres del día) para UNIR en el consolidado.
  const conteoPorCajero = React.useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of cuadres) if (c.userId) m[c.userId] = c.countedCash;
    return m;
  }, [cuadres]);
  const contadoLocal = React.useMemo(
    () => totalConteo(denoms.map((d) => ({ valor: d.value, cantidad: conteo[d.id] ?? 0 }))),
    [denoms, conteo],
  );
  const salesCash = reporte.detalle.efectivo.amount;
  const inicioInput = esConsolidado ? (reporte.reconciliation?.fondoInicial ?? 0) : aplicarInicio ? Math.max(0, Number(inicioStr) || 0) : 0;
  // Mientras el cajero está TECLEANDO su propio conteo se usa la fórmula legacy en vivo (el BE no
  // puede conocer lo que aún no se guardó); en cualquier otro caso — recién abierto, o el
  // consolidado de gerencia (ya NO se suma a mano, bug real 03-oct-2026) — manda siempre la
  // reconciliación resuelta por el BE. El cuadre ya CERRADO queda fuera: su diferencia está
  // sellada y no se toca (no-scope del handoff).
  const escribiendo = (!esConsolidado || managerCounting) && !cerrado && Object.values(conteo).some((c) => c > 0);
  const vivo = estadoCuadreVivo({
    escribiendo,
    contadoLocal,
    inicioLocal: inicioInput,
    salesCash,
    reconciliacion: reporte.reconciliation ?? null,
  });
  // `vivo.inicio` cae al fondoInicial ya guardado (0 si nada se ha abierto hoy) hasta que se
  // empieza a contar — editar Inicio/Aplica no se veía reflejado antes de eso. Para UN cajero el
  // Inicio mostrado es siempre el de pantalla, con la diferencia recalculada sobre ESE valor. El
  // consolidado sigue 100% del BE (Σ de todos los cajeros, bug real 03-oct-2026 no se repite).
  const inicioEnVivo = esConsolidado ? vivo.inicio : inicioInput;
  const diferenciaEnVivo = esConsolidado
    ? vivo.diferencia
    : diferenciaCaja(vivo.contado, inicioEnVivo, salesCash);
  const inicio = cerrado ? inicioInput : inicioEnVivo;
  const contado = cerrado ? contadoLocal : vivo.contado;
  const diferencia = cerrado ? (cuadreInicial?.difference ?? 0) : diferenciaEnVivo;
  const aDepositar = cerrado ? contado - inicio : contado - inicioEnVivo;
  // Nadie ha guardado un conteo real todavía: nunca el verde de "cuadra" (handoff
  // cuadre-efectivo-sin-conteo-descuadra-handoff-fe.md). EXCEPTO con `countRequired: false`
  // (centro en modo `single`, BE #566): el conteo de esta división es respaldo, no obligatorio —
  // no parpadear "sin contar" por no haberlo hecho. Ausente/`true` = como siempre.
  const sinContar = !cerrado && vivo.sinContar && reporte.countMode?.countRequired !== false;
  const porCajero = reporte.porCajero ?? [];

  // Sign-off («Acepto»): the cashier signs her own sheet; caja.ver_todos signs any sheet as manager.
  const signNow = figuresOfReport(reporte);
  const canSignCashier = !esConsolidado && (usuarioId === undefined || usuarioId === meId);
  const signOff = useCashSignOff({
    sheetId: cuadreInicial?.id ?? null,
    ensureSheet: async () => (await abrirCuadre(openPayload)).id,
    isCashierSheet: !esConsolidado,
    now: signNow,
    meId,
    canSignCashier,
    canSignSupervisor,
    centerId: centro,
    // BE #605, handoff firmas-consolidado-desde-ventas: los bloques son quien COBRÓ hoy
    // (`porCajero`), no quien abrió una hoja — Waldemar cobró sin hoja propia y antes no salía.
    siblings: esConsolidado
      ? () => resolveCashierSiblings({ porCajero, cuadres, division, centerId: centro, nameFor: (uid) => cajeros.find((x) => x.userId === uid)?.name ?? null })
      : undefined,
    siblingNow: async (sib) => figuresOfReport(await getReporteDia(fecha, division, sib.userId)),
    onSigned: onReload,
  });

  // Subtotales informativos de tarjetas (p.ej. "VISA + MASTERCARD"): ver lib/caja/totales.ts.
  const subtotalesTarjeta = React.useMemo(
    () => calcSubtotalesTarjeta(grupos, reporte.porGrupo, reporte.detalle.totalTarjetas),
    [grupos, reporte],
  );
  // Ya vienen acotadas a esta (fecha × división) por el BE (PR #439): vacío = "nadie cobró", no un
  // roster roto — se pinta el aviso, sin fallback que lo oculte.
  const opcionesCajero: Array<{ usuarioId: string; nombre: string }> = cajeros.map((c) => ({
    usuarioId: c.userId,
    nombre: c.name,
  }));

  // Limpia la selección si el cajero elegido no está en la lista de esta fecha (cambió de fecha, o
  // nadie cobró) — `.some` en vacío ya da `false`, cubre ambos casos sin chequeo aparte.
  React.useEffect(() => {
    if (!isGerencia || esConsolidado) return;
    if (!cajeros.some((c) => c.userId === usuarioId)) setScope("consolidated");
  }, [cajeros, usuarioId, esConsolidado, isGerencia, setScope]);

  async function procesarCierre() {
    setProcesando(true);
    try {
      // Never `inicio` (presentation, may fall to 0): it wiped the typed Inicio on close (real bug).
      await autosave.flush(); // no autosave in flight while closing (the BE re-inserts count lines)
      const abierto = await abrirCuadre(openPayload);
      const lineas = Object.entries(conteo)
        .filter(([, c]) => c > 0)
        .map(([denominationId, quantity]) => ({ denominationId, quantity }));
      if (lineas.length) await contarCuadre(abierto.id, lineas);
      await cerrarCuadre(abierto.id);
      toast.success(t("closeConfirmOk"));
      onReload();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setProcesando(false);
    }
  }

  function exportar() {
    const r = reporte;
    const rows: Array<Array<string | number>> = [
      [t("title"), t(`division.${division}`), fecha],
      [],
      [t("payments.cards")],
      [t("payments.type"), t("payments.qty"), t("payments.amount")],
      ...r.detalle.tarjetas.map((x) => [x.name, x.quantity, x.amount]),
      [t("payments.totalCards"), "", r.detalle.totalTarjetas],
      [],
      [t("payments.otherMethods")],
      ...r.detalle.otros.map((x) => [x.name, x.quantity, x.amount]),
      [],
      [t("payments.general")],
      [t("payments.opening"), inicio],
      [t("payments.salesCash"), r.detalle.efectivo.amount],
      [t("payments.electronic"), r.detalle.totalElectronicas],
      [t("payments.totalCMA"), r.detalle.total],
      [t("payments.grossBilling"), r.sales.bruto],
      [t("payments.returns"), r.refunds.total],
      [t("payments.netBilling"), r.sales.neto],
      [t("payments.cashInDrawer"), contado],
      [t("summary.variance"), diferencia],
    ];
    const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cuadre-${division}-${fecha}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("exported"));
  }

  const hint = esConsolidado && !managerCounting
    ? t("count.consolidatedHint")
    : !esHoy && !puedeRetroactivo
      ? t("count.pastLocked")
      : undefined;

  // Selector de alcance (solo gerencia), on the date's row when the page gives us its slot.
  const scopeSelector = isGerencia && (
    <CuadreScopeSelector
      scope={scope}
      onChange={(v) => setScope(v as Scope)}
      opcionesCajero={opcionesCajero}
      meId={meId}
      cerrado={cerrado}
    />
  );

  return (
    <div className="space-y-4">
      {filterSlot ? scopeSelector && createPortal(scopeSelector, filterSlot) : scopeSelector}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        {/* Panel izquierdo: conteo + inicio + resumen por cajero */}
        <div className="space-y-4">
          {esConsolidado && isGerencia && puedeContarDia && <ConsolidatedCountBar counting={managerCounting} onCount={() => setManagerCounting(true)} backToSum={async () => { await autosave.flush(); await contarCuadre((await abrirCuadre(openPayload)).id, []); setManagerCounting(false); setConteo({ ...conteoSuma }); onReload(); }} />}
          <ConteoDenominaciones
            denominaciones={denoms}
            cantidades={conteo}
            disabled={!contarHabilitado}
            hint={hint}
            saveState={contarHabilitado ? autosave.state : "idle"}
            fondo={cerrado ? inicio : inicioEnVivo}
            aDepositar={aDepositar}
            onChange={(id, cantidad) => setConteo((prev) => ({ ...prev, [id]: cantidad }))}
          />

          {/* Inicio (fondo de apertura) — input con aplicar/limpiar (calca CMA). En consolidado no
              se edita: el Inicio es la suma de los fondos de cada cajero (se ve en el resumen). */}
          {!esConsolidado && (
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-card ring-1 ring-foreground/10 shadow-sm shadow-[rgba(16,32,64,0.06)] px-4 py-3">
              <Label htmlFor="inicio" className="text-sm font-medium">
                {t("payments.opening")}
              </Label>
              <Input
                id="inicio"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                disabled={!contarHabilitado || !aplicarInicio}
                value={inicioStr}
                onChange={(e) => setInicioStr(e.target.value)}
                className="h-9 w-28 text-right tabular-nums"
              />
              <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Checkbox
                  checked={aplicarInicio}
                  disabled={!contarHabilitado}
                  onCheckedChange={(v) => setAplicarInicio(v === true)}
                />
                {t("applyOpening")}
              </label>
            </div>
          )}

          {isGerencia && (
            <DesgloseCajeros
              cajeros={porCajero}
              conteoPorCajero={conteoPorCajero}
              meId={meId}
              activeUsuarioId={scope.startsWith("user:") ? scope.slice(5) : null}
              onPick={(uid) => setScope(uid ? (`user:${uid}` as Scope) : "consolidated")}
            />
          )}
        </div>

        {/* Panel derecho: resumen de pagos + acciones */}
        <ResumenPagos
          division={division}
          detalle={reporte.detalle}
          subtotalesTarjeta={subtotalesTarjeta}
          ventas={reporte.sales}
          devoluciones={reporte.refunds}
          inicio={inicio}
          salesCash={salesCash}
          contado={contado}
          aDepositar={aDepositar}
          diferencia={diferencia}
          sinContar={sinContar}
          cerrado={cerrado}
          cerradoEn={cuadreInicial?.closedAt ?? null}
          canProcesar={contarHabilitado && canCerrar && closeEnabled}
          procesando={procesando}
          onProcesar={procesarCierre}
          onExport={exportar}
          canEmail={!!cuadreInicial}
          emailPanel={cuadreInicial && <CashEmailPanel centerId={centro} send={(emails) => enviarCuadreEmail(cuadreInicial.id, emails, centro)} />}
        />
      </div>

      {/* A biller on the consolidated (caja.ver_todos) signs HER sheet: one click takes her to it. */}
      <CashSignOffPanel signOff={signOff} now={signNow} meId={meId} canSignCashier={canSignCashier} canSignSupervisor={canSignSupervisor} onSignMine={esConsolidado && meId && cajeros.some((c) => c.userId === meId) ? () => setScope(`user:${meId}`) : undefined} />

      {/* Settlements escaneado: junto a la firma (antes solo vivía al pie del cuadre, fuera de vista
          y SIN pintar nada en consolidado/sin abrir — el dueño no lo encontraba). Handoff
          .personal/handoff-cuadre-adjuntar-settlements.md. */}
      {cuadreInicial?.id ? (
        <CuadreAttachments reconciliationId={cuadreInicial.id} centroId={centro} />
      ) : (
        <CuadreAttachmentsOverview cuadres={cuadres} cajeros={cajeros} centroId={centro} onPick={(uid) => setScope(`user:${uid}`)} onOpenSheet={(uid) => abrirCuadre({ division, userId: uid, date: fecha }).then((r) => r.id)} />
      )}

      {/* Facturas pendientes */}
      <FacturasPendientes pendientes={reporte.pendientes} centroId={centro} />

      {/* Pie del cuadre para contabilidad: documentos del día + bloque tributario + hoja impresa firmable.
          En el consolidado los números del resumen son la UNIÓN de cajeros; el detalle/tributario del BE
          es del reporte del día (mismos filtros: división + centro). Handoff HANDOFF-pie-del-cuadre. */}
      <CuadreDetalle
        division={t(`division.${division}`)}
        fecha={fecha}
        centroNombre={centroNombre}
        reporte={reporte}
        subtotalesTarjeta={subtotalesTarjeta}
        firmas={signOff.printed}
        firmaTexto={signOff.statement}
        reconciliationId={cuadreInicial?.id}
        centroId={centro}
        resumen={{
          inicio,
          salesCash,
          electronicas: reporte.detalle.totalElectronicas,
          totalTarjetas: reporte.detalle.totalTarjetas,
          totalDia: reporte.detalle.total,
          bruto: reporte.sales.bruto,
          devuelto: reporte.refunds.total,
          neto: reporte.sales.neto,
          contado,
          aDepositar,
          diferencia,
        }}
      />
    </div>
  );
}
