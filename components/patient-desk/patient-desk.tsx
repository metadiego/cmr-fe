"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  Cancel01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons"

import {
  filterByConsultationSubtype,
  sortByArrival,
  asConsultationView,
  filterByKind,
  filterByService,
  filterByServiceArrivedPending,
  filterPatients,
  isPresentWithoutInvoice,
  orderSections,
  servicesOfTheDay,
  type PatientKind,
} from "@/lib/frontdesk/patient-day"
import { useMyFrontdeskPreference } from "@/hooks/use-frontdesk-default-tab"
import { cn } from "@/lib/utils"
import { usePatientDay, useServiceBoards } from "@/hooks/use-patient-day"
import { useCentroGate as useCenterGate } from "@/hooks/use-centro-gate"
import { todayISO } from "@/components/frontdesk/frontdesk-board.helpers"
import { ActiveFilterPills } from "@/components/patient-desk/active-filter-pills"
import { useSelfCheckInToday } from "@/hooks/use-self-check-in-today"
import { useSelfCheckInEnabled } from "@/hooks/use-self-check-in-enabled"
import { usePatientDeskToolbar } from "@/hooks/use-patient-desk-toolbar"
import { useDeskListsToday } from "@/hooks/use-desk-lists-today"
import { usePatientDeskLiveEvents } from "@/hooks/use-patient-desk-live-events"
import { PatientDeskToolbarRow } from "@/components/patient-desk/patient-desk-toolbar-row"
import { EnSalaSummary } from "@/components/patient-desk/en-sala-summary"
import { splitDeskListEntries } from "@/lib/desk-lists/split-by-presence"
import { TherapyBookingForm } from "@/components/patient-desk/therapy-booking-form"
import { BoardAppointmentModal } from "@/components/tablero/board-appointment-modal"
import { CentroPicker as CenterPicker } from "@/components/facturacion/centro-picker"
import { PatientListView } from "@/components/patient-desk/patient-list-view"
import { TherapyQueueStrip } from "@/components/patient-desk/therapy-queue-strip"
import { UnconfirmedMatches } from "@/components/patient-desk/unconfirmed-matches"
import { useTherapyQueue } from "@/hooks/use-therapy-queue"
import { PatientDeskSkeleton } from "@/components/patient-desk/patient-desk-skeleton"
import { ServiceFilterDropdown, type ServiceOfTheDay } from "@/components/patient-desk/service-filter-dropdown"
import { DaySummaryDialog } from "@/components/patient-desk/day-summary-dialog"
import type { ScheduleRequest } from "@/components/patient-desk/patient-detail"
import { EnTerapiaSinAsistirBanner } from "@/components/frontdesk/en-terapia-sin-asistir-banner"
import type { OverdueVisit } from "@/lib/frontdesk/overdue-visits"
import { PageContainer, PageHeader } from "@/components/ui/page"
import { Input } from "@/components/ui/input"
import { DayStepper } from "@/components/kit/day-stepper"

// Patient desk — the frontdesk turned around (alternative to /boards/frontdesk, which stays as is):
// the day's patients first, services and consultation together; pick one to see and work all their
// services, each with its own columns: the day's patients on the left, the selected one on the right
// (the owner picked this layout over an expandable table, 10-oct-2026). The center is the one picked in
// the top bar — no second selector here.
export function PatientDesk() {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  const gate = useCenterGate()
  const router = useRouter()
  // Leído UNA vez al montar (lazy initializers) y re-escrito en la URL abajo — mismo patrón que
  // FacturasListView: así "Ficha" (Link, no recarga) + el "Volver" de la ficha (router.back())
  // restauran esta pantalla EXACTAMENTE como estaba, en vez de los valores por defecto (13-oct-2026).
  const initialParams = useSearchParams()
  // Restaurar TODO lo de arriba sirve para volver de una ficha abierta HOY — no para heredar el
  // filtro de ayer en una pestaña que quedó abierta (o una URL vieja): si la fecha en la URL no es
  // HOY, se ignoran kind/subtype/service/query/selección y se arranca en limpio (handoff
  // quejas-de-mostrador-2026-10-20 §3 — el tablero debe abrir siempre en «Todos los tipos»).
  const freshToday =
    !initialParams.get("date") || initialParams.get("date") === todayISO()

  const [date, setDate] = React.useState(
    () => initialParams.get("date") ?? todayISO()
  )
  const [query, setQuery] = React.useState(() =>
    freshToday ? (initialParams.get("q") ?? "") : ""
  )
  const [selectedId, setSelectedId] = React.useState<string | null>(() =>
    freshToday ? initialParams.get("p") : null
  )
  const [schedule, setSchedule] = React.useState<
    (ScheduleRequest & { open: boolean }) | { open: false }
  >({ open: false })
  const [addingConsultation, setAddingConsultation] = React.useState<
    | { open: true; pacienteId?: string; pacienteNombre?: string }
    | { open: false }
  >({ open: false })

  const selfCheckInToday = useSelfCheckInToday(gate.centro)
  const selfCheckInEnabled = useSelfCheckInEnabled(gate.centro)
  // Per-center visibility of every OTHER optional toolbar/header element (cmr-be #943); self
  // check-in keeps its own hook above (fails closed, the opposite of this one — see
  // lib/frontdesk/desk-toolbar-visible.ts).
  const toolbar = usePatientDeskToolbar(gate.centro)
  const liveLocationVisible = toolbar.isVisible("liveLocation")
  const freeDoctorsVisible = toolbar.isVisible("freeDoctors")
  const nurseStatusVisible = toolbar.isVisible("nurseStatus")
  const technicianStatusVisible = toolbar.isVisible("technicianStatus")
  const deskListsVisible = toolbar.isVisible("deskLists")
  const noInvoiceChipVisible = toolbar.isVisible("noInvoiceChip")
  const bookMenuVisible = toolbar.isVisible("bookMenu")
  const therapyQueueStripVisible = toolbar.isVisible("therapyQueueStrip")
  const unconfirmedMatchesVisible = toolbar.isVisible("unconfirmedMatches")
  const inRoomSummaryVisible = toolbar.isVisible("inRoomSummary")
  const deskLists = useDeskListsToday(gate.centro)
  const { onAutoregistro, onDeskList } = usePatientDeskLiveEvents(selfCheckInToday, deskLists)
  const day = usePatientDay(gate.centro, date, onAutoregistro, onDeskList)
  // One queue subscription for the strip and the doctors dropdown («En consulta ahora»).
  const therapyQueue = useTherapyQueue(gate.centro, date)
  // Services / consultation / all. Starts on consultation for whoever has «lands on Consulta» in their
  // staff record (the reception people, set per person in the staff screen — not a role list here).
  const preference = useMyFrontdeskPreference(gate.centro)
  const [kindPicked, setKindPicked] = React.useState<PatientKind | null>(() => {
    if (!freshToday) return null
    const k = initialParams.get("kind")
    return k === "all" || k === "services" || k === "consultation" ? k : null
  })
  const kind: PatientKind =
    kindPicked ??
    (preference.state.kind === "ok" &&
    preference.state.data?.frontdeskStartsOnConsultation
      ? "consultation"
      : "all")
  // Sub-filter WITHIN the active kind: one service ("Servicios") or one subtype ("Consulta") — both
  // data-driven (servicesOfTheDay / the board's own subtype catalog), never a hardcoded list. Cleared
  // whenever the kind itself changes, so the little arrow never carries a stale, invisible filter.
  const [serviceFilter, setServiceFilter] = React.useState<string | null>(() =>
    freshToday ? initialParams.get("service") : null
  )
  const [consultSubtypeFilter, setConsultSubtypeFilter] = React.useState<
    string | null
  >(() => (freshToday ? initialParams.get("subtype") : null))
  // Narrows the service filter further to "arrived but not yet attended" — the owner's N=presente/
  // N=asistidos gap (06-nov-2026), one click away from the dropdown's own counts.
  const [serviceArrivedPending, setServiceArrivedPending] = React.useState(false)
  // cmr-be #802's badge, made clickable (owner, 02-dic-2026): orthogonal to kind/service/consult —
  // stays on across tab switches like `query` does, cleared only by its own pill or a new click.
  const [selfCheckInFilter, setSelfCheckInFilter] = React.useState(false)
  // cmr-be #889: "Pacientes sin factura" — orthogonal like selfCheckInFilter, but switches to the
  // Consulta tab when turned on (consultations only, handoff-chip-presentes-sin-factura.md).
  const [noInvoiceFilterRaw, setNoInvoiceFilter] = React.useState(false)
  // cmr-be #804: at most ONE desk-list filter active at a time (clicking a bubble again clears it).
  const [deskListFilterRaw, setDeskListFilter] = React.useState<string | null>(null)
  // Never leave a filter active with its chip hidden (cmr-be #943): derived, not synced via an
  // effect, so a center that switches an element off while someone has it filtered never leaves an
  // invisible filter silently applied on screen, yet the raw pick survives if it comes back visible.
  const noInvoiceFilter = noInvoiceChipVisible && noInvoiceFilterRaw
  const deskListFilter = deskListsVisible ? deskListFilterRaw : null
  const pickServiceFilter = (serviceId: string | null, pendingOnly = false) => {
    setServiceFilter(serviceId)
    setServiceArrivedPending(serviceId ? pendingOnly : false)
  }
  const pickKind = (k: PatientKind) => {
    setKindPicked(k)
    setServiceFilter(null)
    setServiceArrivedPending(false)
    setConsultSubtypeFilter(null)
    setNoInvoiceFilter(false)
  }
  const toggleNoInvoiceFilter = () => {
    if (noInvoiceFilter) {
      setNoInvoiceFilter(false)
      return
    }
    pickKind("consultation")
    setNoInvoiceFilter(true)
  }
  // A patient clicked in the therapy queue (owner, 23-nov-2026: "que filtre y traiga el paciente para
  // que vaya más rápido") — the queue is always a therapy, never a consultation, so "services" with no
  // sub-filter is the one kind guaranteed to show them, whatever the screen was filtered to before.
  const selectFromQueue = (patientId: string) => {
    pickKind("services")
    setQuery("")
    setSelectedId(patientId)
  }  // Same, from the CONSULTAS bubble (cmr-be #782): a consultation patient shows in the Consulta view.
  const selectFromConsultationQueue = (patientId: string) => {
    pickKind("consultation")
    setQuery("")
    setSelectedId(patientId)
  }

  // A visit left open on a past day, clicked in the banner (owner, 24-nov-2026): its day, its kind (and
  // service), that patient selected — so it is closed with the desk's own cells, nothing parallel.
  const openOverdueVisit = (v: OverdueVisit) => {
    setDate(v.date)
    pickKind(v.kind)
    if (v.kind === "services" && v.serviceId) setServiceFilter(v.serviceId)
    setQuery("")
    setSelectedId(v.patientId)
  }
  const [summaryOf, setSummaryOf] = React.useState<ServiceOfTheDay | null>(null)
  const servicesToday = React.useMemo(
    () => servicesOfTheDay(day.patients),
    [day.patients]
  )
  const consultSubtypes = React.useMemo(
    () =>
      [...(day.consultationDefinition?.subtypes ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
    [day.consultationDefinition]
  )
  // A desk-list filter paints straight from the list's OWN entries (BE arrival order), never by
  // matching ids against the board's already kind/service-filtered rows — a pharmacy-only booking
  // (cmr-be #805) has `inClinic: false` and NO row on the board at all, so filtering the board's rows
  // would silently drop it (handoff .personal/handoff-citas-de-farmacia.md §"FE, solo esto" 3).
  const activeDeskList = deskListFilter ? deskLists.lists.find((l) => l.slug === deskListFilter) : undefined
  const deskListSplit = React.useMemo(
    () => (activeDeskList ? splitDeskListEntries(activeDeskList.entries, day.patients) : null),
    [activeDeskList, day.patients],
  )
  const patients = React.useMemo(() => {
    if (deskListSplit) return filterPatients(deskListSplit.inClinic, query)
    let list = filterByKind(day.patients, kind)
    const serviceFiltered = kind === "services" && !!serviceFilter
    if (serviceFiltered) {
      list =
        serviceArrivedPending
          ? filterByServiceArrivedPending(list, serviceFilter!)
          : filterByService(list, serviceFilter!)
    }
    if (kind === "consultation")
      list = sortByArrival(
        filterByConsultationSubtype(list, consultSubtypeFilter).map(
          asConsultationView
        )
      )
    // Pending sections first, unless a service filter sets the order (handoff lo-pendiente-primero).
    list = orderSections(list, {
      serviceFiltered,
      isTerminal: day.isConsultationTerminal,
    })
    list = filterPatients(list, query)
    if (selfCheckInFilter) list = list.filter((p) => selfCheckInToday.arrivedAt.has(p.patientId))
    if (noInvoiceFilter) list = list.filter(isPresentWithoutInvoice)
    return list
  }, [
    deskListSplit,
    day.patients,
    day.isConsultationTerminal,
    kind,
    serviceFilter,
    serviceArrivedPending,
    consultSubtypeFilter,
    query,
    selfCheckInFilter,
    selfCheckInToday.arrivedAt,
    noInvoiceFilter,
  ])
  // Nuevos/seguimiento EN SALA HOY (dueño, 06-nov-2026): solo pacientes PRESENTES — contar la lista
  // completa (agendados que ni han llegado) no dice nada útil sobre lo que está pasando ahora mismo.
  // `presentAt` ya es el de la CONSULTA (asConsultationView lo pisa con consultationPresentAt), no el
  // de un servicio. Data-driven del catálogo de subtipos del tablero (consultSubtypes), nunca
  // "nueva"/"seguimiento" a mano, para que cubra cualquier subtipo que el centro configure.
  // Same numbers in every tab (the toolbar does not change when switching): the whole day's
  // consultations, not the tab's filtered list.
  const consultSubtypeCounts = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of consultSubtypes) counts.set(s.slug, 0)
    for (const p of filterByKind(day.patients, "consultation").map(asConsultationView)) {
      if (!p.presentAt) continue
      for (const slug of p.consultationSubtypes) {
        if (counts.has(slug)) counts.set(slug, (counts.get(slug) ?? 0) + 1)
      }
    }
    return counts
  }, [day.patients, consultSubtypes])
  // Same count in every tab (owner, 13-dic-2026) — the whole day's consultations, not the tab's
  // filtered list, same as consultSubtypeCounts above.
  const noInvoiceCount = React.useMemo(
    () => filterByKind(day.patients, "consultation").filter(isPresentWithoutInvoice).length,
    [day.patients]
  )
  // List view: keep a selection that still exists, else the first patient.
  const effectiveSelected = patients.some((p) => p.patientId === selectedId)
    ? selectedId
    : (patients[0]?.patientId ?? null)
  // Only the open patient's service boards are fetched (and refetched on every refresh).
  const boardsBySlug = useServiceBoards(
    gate.centro,
    date,
    (day.patients.find((p) => p.patientId === effectiveSelected)?.services ?? []).map((s) => s.slug),
    day.refreshTick
  )
  const data = React.useMemo(() => ({ ...day, boardsBySlug }), [day, boardsBySlug])

  // First load (or a new date/center): skeleton instead of a "0 patients" count and an empty list.
  const loadingDay =
    gate.cargando ||
    (!!gate.centro && data.loading && data.patients.length === 0)

  // Mantiene la URL al día con TODO lo que define esta vista (fecha, búsqueda, kind, sub-filtro y el
  // paciente que se ve ahora, aunque nunca se haya clicado — effectiveSelected, no el crudo
  // selectedId). `replace` (no `push`): cada tecleo no debe llenar el historial, solo la entrada
  // actual queda al día para cuando "Volver" de la ficha haga router.back().
  React.useEffect(() => {
    const sp = new URLSearchParams()
    sp.set("date", date)
    if (query) sp.set("q", query)
    if (kindPicked) sp.set("kind", kindPicked)
    if (serviceFilter) sp.set("service", serviceFilter)
    if (consultSubtypeFilter) sp.set("subtype", consultSubtypeFilter)
    if (effectiveSelected) sp.set("p", effectiveSelected)
    router.replace(`?${sp.toString()}`, { scroll: false })
  }, [
    date,
    query,
    kindPicked,
    serviceFilter,
    consultSubtypeFilter,
    effectiveSelected,
    router,
  ])

  const serviceName = (slug: string) =>
    [...data.servicesById.values()].find((s) => s.slug === slug)?.name

  return (
    <PageContainer>
      {/* Title only: on this sidebar destination the shell shows it, so PageHeader renders nothing.
          The live badge sits in the toolbar instead of costing the page a row of its own. */}
      <PageHeader title={t("title")} />
      {!gate.cargando && !gate.sinCentro && !gate.necesitaPicker && (
        <EnTerapiaSinAsistirBanner centro={gate.centro} onOpenVisit={openOverdueVisit} />
      )}

      {/* ONE row, the same in every tab (owner, 17-nov-2026): what the list shows on the left (tab,
          sub-filter, date, search), who is free right now and «Citar» on the right. Facts about the
          list («En sala») and «En vivo» (a dot) head the list itself. */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex h-9 items-stretch gap-0.5 rounded-lg bg-muted p-1"
          role="group"
          aria-label={t("kindLabel")}
        >
          {(["all", "services", "consultation"] as const).map((k) => {
            const active = kind === k
            // The active Servicios/Consulta tab carries its own sub-filter: clicking it opens the menu
            // (owner, 17-nov-2026: no separate ▾ button floating next to the tabs).
            const hasMenu = active && k !== "all"
            // «Consulta» has its own color when the BE catalogue sets one (consultationTab.color, same
            // field every service board carries); «Servicios» groups many boards, each with its OWN
            // color, so there is no single color to give that tab — it stays on the generic primary.
            // No color from the BE yet (owner, 23-nov-2026: no API to set one today) → the `warning`
            // theme token, the only other solid tone in the kit, so Consulta still reads as its own tab
            // instead of the same primary fill as Todos/Servicios.
            const consultColor = k === "consultation" ? data.consultationTab?.color : null
            const tab = (
              <button
                key={k}
                type="button"
                onClick={hasMenu ? undefined : () => pickKind(k)}
                aria-pressed={active}
                style={active && consultColor ? { color: consultColor } : undefined}
                className={cn(
                  // Segmented control: the active tab is a raised white chip; Consulta keeps its own
                  // color as the chip's text (the BE color, else the warning tone), the others primary.
                  "inline-flex items-center gap-1 rounded-md px-3 text-sm font-medium transition-colors",
                  active
                    ? cn(
                        "bg-card shadow-sm",
                        consultColor ? "" : k === "consultation" ? "text-warning-foreground" : "text-primary"
                      )
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t(`kind.${k}`)}
                {hasMenu && <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5" />}
              </button>
            )
            return hasMenu ? (
              <ServiceFilterDropdown
                key={k}
                kind={kind}
                serviceFilter={serviceFilter}
                consultSubtypeFilter={consultSubtypeFilter}
                servicesToday={servicesToday}
                consultSubtypes={consultSubtypes}
                onPickService={pickServiceFilter}
                onPickConsultSubtype={setConsultSubtypeFilter}
                onOpenSummary={setSummaryOf}
                trigger={tab}
              />
            ) : (
              tab
            )
          })}
        </div>
        {/* El filtro activo se ve, no solo se infiere del ícono relleno — antes alguien dejaba
            "Seguimiento" puesto y no se daba cuenta de que algunos pacientes no aparecían (handoff
            quejas-de-mostrador-2026-10-20 §3). */}
        <ActiveFilterPills
          kind={kind}
          serviceFilter={serviceFilter}
          serviceArrivedPending={serviceArrivedPending}
          servicesToday={servicesToday}
          onClearService={() => pickServiceFilter(null)}
          consultSubtypeFilter={consultSubtypeFilter}
          consultSubtypes={consultSubtypes}
          onClearConsultSubtype={() => setConsultSubtypeFilter(null)}
          selfCheckInFilter={selfCheckInFilter}
          onClearSelfCheckIn={() => setSelfCheckInFilter(false)}
          noInvoiceFilter={noInvoiceFilter}
          onClearNoInvoice={() => setNoInvoiceFilter(false)}
          deskListFilter={deskListFilter}
          deskLists={deskLists.lists}
          onClearDeskList={() => setDeskListFilter(null)}
        />
        <DayStepper size="default" date={date} today={todayISO()} onDate={setDate} showToday={false} />
        <div className="relative min-w-48 flex-1 sm:max-w-md">
          <HugeiconsIcon
            icon={Search01Icon}
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            placeholder={t("searchPlaceholder")}
            className="pr-8 pl-9"
            aria-label={t("searchPlaceholder")}
          />
          {/* Antes no había forma de limpiar sin borrar a mano — un récord buscado dejaba el panel
              "congelado" en ese paciente sin que se notara por qué (handoff
              quejas-de-mostrador-2026-10-20 §5). El SSE de usePatientDay no depende de `query` (filtra
              client-side sobre data.patients ya cargada), así que sigue vivo con la búsqueda puesta. */}
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("clearSearch")}
              title={t("clearSearch")}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
            </button>
          )}
        </div>
        <PatientDeskToolbarRow
          centerId={gate.centro}
          centerName={gate.centroNombre}
          serviceName={serviceName}
          consultationRows={data.consultations?.rows ?? []}
          date={date}
          inConsultation={therapyQueue.queue?.consultation?.inConsultation}
          onSelectConsultationPatient={selectFromConsultationQueue}
          onDataRefresh={data.refresh}
          liveLocationVisible={liveLocationVisible}
          freeDoctorsVisible={freeDoctorsVisible}
          nurseStatusVisible={nurseStatusVisible}
          technicianStatusVisible={technicianStatusVisible}
          selfCheckInEnabled={selfCheckInEnabled}
          selfCheckInCount={selfCheckInToday.count}
          onToggleSelfCheckInFilter={() => setSelfCheckInFilter((v) => !v)}
          deskListsVisible={deskListsVisible}
          deskLists={deskLists.lists}
          deskListFilter={deskListFilter}
          onToggleDeskList={(slug) => setDeskListFilter((v) => (v === slug ? null : slug))}
          onDeskListsRefresh={deskLists.refresh}
          noInvoiceChipVisible={noInvoiceChipVisible}
          noInvoiceCount={noInvoiceCount}
          noInvoiceFilter={noInvoiceFilter}
          onToggleNoInvoiceFilter={toggleNoInvoiceFilter}
          bookMenuVisible={bookMenuVisible}
          onBookService={() =>
            setSchedule({
              open: true,
              pacienteId: "",
              servicioId: kind === "services" ? (serviceFilter ?? undefined) : undefined,
            })
          }
          onBookConsultation={() => setAddingConsultation({ open: true })}
        />
      </div>

      {/* No margins here: PageContainer's gap spaces the rows, and a strip that renders nothing
          (no queue today) adds no gap, so no empty band is left behind. */}
      {therapyQueueStripVisible && (
        <TherapyQueueStrip
          centerId={gate.centro}
          therapyQueue={therapyQueue}
          date={date}
          onSelectPatient={selectFromQueue}
          onSelectConsultationPatient={selectFromConsultationQueue}
          onOpenConsultations={() => pickKind("consultation")}
        />
      )}
      {/* Booked but unconfirmed appointments matching the finder, with «Confirmar y presente». */}
      {unconfirmedMatchesVisible && (
        <UnconfirmedMatches
          query={query}
          centerId={gate.centro}
          date={date}
          today={todayISO()}
          onDone={(id, hasMedical) => (hasMedical ? selectFromConsultationQueue(id) : selectFromQueue(id))}
        />
      )}
      {summaryOf && gate.centro && (
        <DaySummaryDialog
          open
          onOpenChange={(v) => !v && setSummaryOf(null)}
          service={{ id: summaryOf.serviceId, name: summaryOf.name }}
          date={date}
          centerId={gate.centro}
          centerName={gate.centroNombre}
        />
      )}

      {gate.cargando ? (
        <PatientDeskSkeleton />
      ) : gate.sinCentro ? (
        <p className="text-sm text-muted-foreground">
          {tRoot("facturacion.general.sinCentro")}
        </p>
      ) : gate.necesitaPicker ? (
        <CenterPicker centros={gate.centros} onPick={gate.pick} />
      ) : data.error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {data.error}
        </p>
      ) : loadingDay ? (
        <PatientDeskSkeleton />
      ) : patients.length === 0 ? (
        <p className="rounded-xl border bg-card shadow-xs px-4 py-16 text-center text-sm text-muted-foreground">
          {query ? t("noMatches") : t("empty")}
        </p>
      ) : (
        <PatientListView
          live={data.live}
          selfCheckedIn={selfCheckInToday.arrivedAt}
          deskLists={deskLists.lists}
          onDeskListsChanged={deskLists.refresh}
          pharmacyOnly={deskListSplit?.pharmacyOnly}
          activeDeskList={activeDeskList}
          headerEnd={
            // Consultation patients in the room: meaningful in Todos and Consulta, not in Servicios.
            inRoomSummaryVisible && kind !== "services" && (
              <EnSalaSummary consultSubtypes={consultSubtypes} consultSubtypeCounts={consultSubtypeCounts} t={t} tRoot={tRoot} />
            )
          }
          patients={patients}
          data={data}
          kind={kind}
          serviceFilter={kind === "services" ? serviceFilter : null}
          date={date}
          centerId={gate.centro}
          selectedId={effectiveSelected}
          onSelect={setSelectedId}
          onSchedule={(r) => setSchedule({ open: true, ...r })}
          onScheduleConsultation={(r) =>
            setAddingConsultation({ open: true, ...r })
          }
        />
      )}

      {schedule.open && (
        <TherapyBookingForm
          patient={
            schedule.pacienteId
              ? { id: schedule.pacienteId, name: schedule.pacienteNombre ?? "" }
              : undefined
          }
          center={gate.centro}
          defaultDate={date}
          defaultServiceId={schedule.servicioId}
          onClose={() => setSchedule({ open: false })}
          onBooked={() => {
            data.refresh()
            setSchedule({ open: false })
          }}
        />
      )}

      {addingConsultation.open && (
        <BoardAppointmentModal
          centroId={gate.centro}
          lockedPatient={
            addingConsultation.pacienteId
              ? {
                  id: addingConsultation.pacienteId,
                  nombre: addingConsultation.pacienteNombre ?? "",
                }
              : undefined
          }
          onClose={() => setAddingConsultation({ open: false })}
          onSaved={data.refresh}
          onFilterPatient={(p) => setQuery(p.nombre)}
        />
      )}
    </PageContainer>
  )
}
