// Paleta de rutas reales de la app para el EDITOR DE MENÚ (components/configuracion/menu-editor.tsx).
//
// OJO: esta lista YA NO arma la barra lateral. Desde la decisión «los accesos los decide el frontend»
// (docs/specs/accesos-los-decide-el-frontend.md) la barra se construye desde el catálogo del BE
// (`GET /menu`) filtrado por permisos — ver hooks/use-menu.ts y lib/nav/nav-groups.ts. Aquí solo
// queda como sugerencias de rutas registrables: el editor ofrece las que aún no están en el catálogo
// para que un admin las dé de alta como DATO (sin desplegar el frontend). Añadir una página nueva a
// esta paleta es opcional (comodidad del editor); no hace falta para que el ítem aparezca en la barra.
export interface NavRoute {
  path: string;
  labelKey: string;
}

export const NAV_MANIFEST: NavRoute[] = [
  { path: "/dashboard", labelKey: "nav.dashboard" },
  // Citas → Scheduling (route-reorg Phase 1)
  { path: "/scheduling/booked", labelKey: "nav.appointmentsDay" },
  { path: "/scheduling/appointments", labelKey: "nav.citas" },
  { path: "/configuration/staff", labelKey: "nav.personal" },
  { path: "/scheduling/calendar", labelKey: "nav.calendario" },
  { path: "/scheduling/slots", labelKey: "nav.cupos" },
  // Board-column config rides here on an interim path; Phase 1 configuration moves it to /configuration/boards/columns.
  { path: "/scheduling/appointments/config/columnas", labelKey: "nav.columnasCitas" },
  // "Frontdesk" (/tablero/frontdesk) y "Atención" (/tablero/atencion) los sirve el BE en /me/menu; NO se
  // declaran aquí. Tampoco `/tablero/citas` (tablero inexistente) ni `/atencion` (alias): duplicaban ítems.
  // Clientes → Patients (route-reorg Phase 1)
  { path: "/patients", labelKey: "nav.clientes" },
  { path: "/patients/legacy-availability", labelKey: "nav.dispLegado" },
  { path: "/patients/protocol-change", labelKey: "nav.cambioProtocolo" },
  { path: "/patients/legacy-availability/preparation", labelKey: "nav.preparacionLegado" },
  // Comunicaciones
  { path: "/communications", labelKey: "nav.comunicaciones" },
  // Capturas de una operadora (cmr-be #892, handoff-callcenter-marypili-y-capturas.md §3): gated on
  // patients.read, not callcenter.read — an admin registers it from the menu editor when ready.
  { path: "/communications/callcenter/captures", labelKey: "nav.callcenterCaptures" },
  // Control del desvío de la central (cmr-be #981, handoff-control-desvio-central.md): gated on
  // callcenter.switchboard.manage (today only admin) — an admin registers it from the menu editor.
  { path: "/communications/callcenter/switchboard", labelKey: "nav.callcenterSwitchboard" },
  // Marypili's daily call report (cmr-be #986, handoff-informe-diario-maripili.md): gated on
  // callcenter.missed.assign (managers) — an admin registers it from the menu editor.
  { path: "/communications/callcenter/assistant-report", labelKey: "nav.callcenterAssistantReport" },
  // Facturación → Billing (route-reorg Phase 1)
  { path: "/billing/invoices", labelKey: "nav.facturacion" },
  { path: "/billing/invoices/new", labelKey: "nav.facturacion_general" },
  { path: "/configuration/billing-groups", labelKey: "nav.gruposFacturacion" },
  { path: "/configuration/courtesy-reasons", labelKey: "nav.motivosCortesia" },
  { path: "/reports/courtesy", labelKey: "nav.reporteCortesias" },
  { path: "/reports/supply-consumption", labelKey: "nav.consumoInsumos" },
  { path: "/reports/sales-by-group", labelKey: "nav.ventasPorGrupo" },
  { path: "/reports/sales-by-user", labelKey: "nav.ventasPorUsuario" },
  { path: "/billing/consultations", labelKey: "nav.facturacionConsultas" },
  // Estadísticas (el BE ya siembra el ítem en /me/menu; aquí para dedup/manifiesto)
  { path: "/reports/services", labelKey: "nav.estadisticas_servicios" },
  // Analítica (BE cmr-be#546/#550, sin ítem seeded todavía): un admin las da de alta desde el editor
  // de menú cuando quiera mostrarlas.
  { path: "/reports/sales-breakdown", labelKey: "nav.estadisticasVentas" },
  { path: "/reports/attendance", labelKey: "nav.estadisticasAsistencia" },
  { path: "/reports/patients-stats", labelKey: "nav.estadisticasPacientes" },
  { path: "/reports/return-rate", labelKey: "nav.tasaRetorno" },
  { path: "/reports/operator-performance", labelKey: "nav.operatorPerformance" },
  // Devoluciones, Cuadre de caja (general/consulta) y Estadísticas diarias NO se registran aquí: ya
  // no son páginas standalone, son pestañas dentro de Facturación/Consultas (ver lib/nav/nav-groups.ts
  // NOT_SURFACED_ROUTES) — ofrecerlas como sugerencia del editor de menú llevaría a una página
  // que ya no existe.
  { path: "/billing/cash/summary", labelKey: "nav.cuadreGeneral" },
  // Inventario → Inventory (route-reorg Phase 1)
  { path: "/inventory", labelKey: "nav.inventario" },
  { path: "/inventory/stock", labelKey: "nav.inventario_existencias" },
  { path: "/inventory/vials", labelKey: "nav.inventario_viales" },
  { path: "/inventory/products", labelKey: "nav.productos" },
  { path: "/inventory/suppliers", labelKey: "nav.proveedores" },
  { path: "/inventory/supplier-presentations", labelKey: "nav.presentaciones" },
  { path: "/inventory/receive-purchase", labelKey: "nav.recibirCompra" },
  { path: "/inventory/invoice-reception", labelKey: "nav.recepcionFactura" },
  { path: "/inventory/recipes", labelKey: "nav.recetas" },
  { path: "/inventory/transfers", labelKey: "nav.transferencias" },
  { path: "/inventory/planning", labelKey: "nav.planificacionCompras" },
  { path: "/inventory/count-reports", labelKey: "nav.inventoryCountReports" },
  // Precios / Servicios
  { path: "/inventory/prices", labelKey: "nav.precios" },
  { path: "/configuration/services", labelKey: "nav.servicios_config" },
  // Configuración / Admin → Configuration (route-reorg Phase 1)
  { path: "/services/nursing-panel", labelKey: "nav.panelEnfermeria" },
  { path: "/configuration/invoice", labelKey: "nav.configFactura" },
  { path: "/configuration/numbering", labelKey: "nav.configNumeracion" },
  { path: "/configuration/required-fields", labelKey: "nav.requisitos_servicio" },
  { path: "/configuration/formats", labelKey: "nav.configFormatos" },
  { path: "/configuration/boards", labelKey: "nav.constructorTableros" },
  { path: "/configuration/menu", labelKey: "nav.menuEditor" },
  { path: "/configuration/nursing-panel", labelKey: "nav.panelEnfermeriaConfig" },
  { path: "/configuration/nursing-statuses", labelKey: "nav.nurseStatusTypes" },
  { path: "/configuration/desk-lists", labelKey: "nav.deskLists" },
  { path: "/configuration/alert-types", labelKey: "nav.alertTypes" },
  { path: "/configuration/functions", labelKey: "nav.functions" },
  { path: "/configuration/patient-fields", labelKey: "nav.datosPaciente" },
  { path: "/configuration/agenda-rules", labelKey: "nav.agendaRules" },
  { path: "/configuration/audit", labelKey: "nav.auditoria" },
  { path: "/admin", labelKey: "nav.admin" },
  { path: "/configuration/board-modules", labelKey: "nav.tableroModulos" },
  { path: "/configuration/cash-count-mode", labelKey: "nav.cashCountMode" },
  { path: "/configuration/inventory-backdate", labelKey: "nav.inventoryBackdate" },
  { path: "/configuration/inventory-count-reports", labelKey: "nav.inventoryCountReportsSettings" },
  { path: "/configuration/sms", labelKey: "nav.smsSettings" },
];
