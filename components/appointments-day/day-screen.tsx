"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"

import { PageContainer, PageHeader } from "@/components/ui/page"
import {
  DayToolbar,
  type StaffOption,
} from "@/components/appointments-day/day-toolbar"
import { DayTable } from "@/components/appointments-day/day-table"
import { DayKpis } from "@/components/appointments-day/day-kpis"
import { ReportActions } from "@/components/reports/report-actions"
import { CallcenterMissedAssignedButton } from "@/components/comunicaciones/callcenter/callcenter-missed-assigned-button"
import { CallbackRequestsButton } from "@/components/appointments-day/callback-requests-button"
import { dayListCsv } from "@/lib/appointments-day/day-list-csv"
import { parseDayUTC } from "@/lib/format/fecha"
import { useCentroPantalla } from "@/hooks/use-centro-pantalla"
import { useMe } from "@/hooks/use-me"
import { useResource } from "@/hooks/use-resource"
import { useCitaStream } from "@/hooks/use-cita-stream"
import { useBookedBy, usePortfolioOwner } from "@/hooks/use-booked-by"
import { getAppointmentsDay, type DayListRow } from "@/lib/api/appointments-day"
import { listStaffByFunction } from "@/lib/api/personal"
import { toStaffOptions, voiceAssistantId } from "@/lib/appointments-day/day-list"
import {
  BOOKER_FUNCTIONS,
  OPERATOR_FUNCTION,
} from "@/lib/pacientes/portfolio-owner"
import { getTiposCita } from "@/lib/api/citas"
import { getServicios } from "@/lib/api/servicios"
import { myStaffId } from "@/lib/auth/who-did-it"
import {
  dayListSearch,
  filterDayListBySearch,
  nowInZone,
  parseDayScreenParams,
  pickedTypes,
  toDayScreenSearch,
  typeOptions as toTypeOptions,
  type DayScreenParams,
  type TypeOption,
} from "@/lib/appointments-day/day-list"
import {
  filterDayListView,
  isDaySortKey,
  knownStages,
  nextDaySort,
  sortDayList,
  stageOptions,
  type DaySort,
} from "@/lib/appointments-day/day-list-view"
import { BUSINESS_TIME_ZONE } from "@/i18n/formats"

/** How often "now" moves on (late / upcoming), in ms. */
const MINUTE = 60_000

// Citas (/scheduling/booked): what is already booked for one day, both kinds, to confirm, change or
// cancel it; for today, who has arrived. One call: GET appointments/day. Every action button comes from
// the row's allowedActions. Spec docs/specs/citas-day-screen.md; API appointment-lifecycle-switch-fe.md.
// "Now" is the center's time: the FE does not receive a center's zone yet, so it is the business zone
// (America/Puerto_Rico), the same default the backend uses for a center without one.
export function AppointmentsDayScreen() {
  const t = useTranslations("appointmentsDay")
  const tRoot = useTranslations()
  const format = useFormatter()
  const printRef = React.useRef<HTMLDivElement>(null)
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()

  const [now, setNow] = React.useState(() => new Date())
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), MINUTE)
    return () => window.clearInterval(id)
  }, [])
  const zoneNow = nowInZone(now, BUSINESS_TIME_ZONE)

  const params = parseDayScreenParams(
    new URLSearchParams(sp.toString()),
    zoneNow.day
  )
  const setParams = (next: Partial<DayScreenParams>) =>
    router.replace(`${pathname}?${toDayScreenSearch({ ...params, ...next })}`, {
      scroll: false,
    })
  const isToday = params.date === zoneNow.day

  // Every clinic the person reads by default; the Clinic filter narrows to one (`?clinic=`).
  const centro = useCentroPantalla("citas.read", "citas.update", null)
  const clinics = centro.centros
  const clinic =
    params.clinic && clinics.some((c) => c.id === params.clinic)
      ? params.clinic
      : null
  const centerIds = clinic ? [clinic] : clinics.map((c) => c.id)
  const centersKey = centerIds.join(",")
  // The header the guard checks: the picked clinic, else one the person reads (the list itself then
  // asks for no centerIds, so the backend reads every clinic the person can).
  const centerId = clinic ?? centerIds[0]
  const me = useMe()
  // undefined while `me` loads (the list waits: never All first, then Me); null = no staff record.
  const staffId =
    me.kind === "loading"
      ? undefined
      : me.kind === "ok"
        ? myStaffId(me.me)
        : null

  // "Agendada por" offers the people who book: front desk and operators (owner, 28-nov-2026), one
  // option per person even when they hold both functions.
  const staffRes = useResource<{ options: StaffOption[]; voiceId: string | null }>(
    () =>
      centerIds.length
        ? Promise.all(
            centerIds.map((id) => listStaffByFunction(BOOKER_FUNCTIONS, id))
          ).then((lists) => ({ options: toStaffOptions(lists), voiceId: voiceAssistantId(lists) }))
        : Promise.resolve({ options: [], voiceId: null }),
    [centersKey]
  )
  const [callbacksOpen, setCallbacksOpen] = React.useState(false)
  // The "Operadora" filter offers only the people holding the operator function (owner, 28-nov-2026):
  // the staff list's `capacity` filter reads Functions (cmr-be #764).
  const operatorsRes = useResource<StaffOption[]>(
    () =>
      centerIds.length
        ? Promise.all(
            centerIds.map((id) => listStaffByFunction(OPERATOR_FUNCTION, id))
          ).then(toStaffOptions)
        : Promise.resolve([]),
    [centersKey]
  )
  const staff = staffRes.state.kind === "ok" ? staffRes.state.data.options : null
  const voiceBookerId = staffRes.state.kind === "ok" ? staffRes.state.data.voiceId : null
  const operators =
    operatorsRes.state.kind === "ok" ? operatorsRes.state.data : null
  // A failed staff list counts as no options (never null): a remembered person falls back to Me / All
  // and the day list still loads.
  const staffOptions =
    staffRes.state.kind === "fail" ? [] : (staff?.map((s) => s.id) ?? null)
  const operatorOptions =
    operatorsRes.state.kind === "fail"
      ? []
      : (operators?.map((s) => s.id) ?? null)
  const iAmOperator = !!staffId && !!operators?.some((o) => o.id === staffId)
  const iAmBooker = !!staffId && !!staff?.some((o) => o.id === staffId)
  const [bookedBy, setBookedBy] = useBookedBy(
    // "Me" in "Agendada por" only means something for someone who books.
    staffId === undefined || staff === null
      ? undefined
      : iAmBooker
        ? staffId
        : null,
    staffOptions
  )
  const [owner, setOwner] = usePortfolioOwner(
    params.owner,
    (v) => setParams({ owner: v }),
    // "Me" in the Operadora filter only means something for an operator.
    staffId === undefined || operators === null
      ? undefined
      : iAmOperator
        ? staffId
        : null,
    operatorOptions
  )

  // The "Type" picker: the medical types and the services of the clinics shown. A failed read counts as no options
  // (never null): a type picked in the URL is dropped and the day list still loads.
  const typesRes = useResource<TypeOption[]>(
    () =>
      centerIds.length
        ? Promise.all([
            getTiposCita(),
            Promise.all(centerIds.map((id) => getServicios(id))),
          ]).then(([types, services]) =>
            toTypeOptions(types, uniqueById(services.flat()))
          )
        : Promise.resolve([]),
    [centersKey]
  )
  const options =
    typesRes.state.kind === "ok"
      ? typesRes.state.data
      : typesRes.state.kind === "fail"
        ? []
        : null
  const picked = pickedTypes(params.types, options)

  const search =
    bookedBy === null || owner === null || picked === null
      ? null
      : dayListSearch({
          ...params,
          centerId: clinic ?? undefined,
          bookedBy,
          portfolioOwner: owner,
          myStaffId: staffId,
          picked,
        }).toString()
  const res = useResource<DayListRow[]>(
    () =>
      centerId && search !== null
        ? getAppointmentsDay(new URLSearchParams(search), centerId)
        : Promise.resolve([]),
    [search, centerId]
  )

  // Until the screen's center is known, the list is loading (never an empty day that is not one).
  const loadedState =
    (centro.cargando && !centerId) || (centerId && search === null)
      ? { kind: "loading" as const }
      : res.state

  // The finder (owner, 01-dic-2026): name, phone or record, over the rows already loaded. Not in the
  // URL — a per-viewer convenience, like the date stepper's "today" default.
  const [query, setQuery] = React.useState("")
  // Sorting by a column (owner, 01-dic-2026): per viewer, not in the URL, like the finder.
  const [sort, setSort] = React.useState<DaySort | null>(null)

  const clinicNames =
    !clinic && clinics.length > 1
      ? new Map(clinics.map((c) => [c.id, c.name]))
      : null
  // Estado and Confirmada (owner, 01-dic-2026) filter the rows already loaded, like the finder; the KPI
  // cards, the CSV and the print follow what is on screen.
  const statuses = knownStages(params.statuses)
  const state =
    loadedState.kind === "ok"
      ? {
          ...loadedState,
          data: sortDayList(
            filterDayListView(filterDayListBySearch(loadedState.data, query), {
              statuses,
              confirmed: params.confirmed,
            }),
            sort,
            clinicNames
          ),
        }
      : loadedState
  const statusOptions =
    loadedState.kind === "ok"
      ? stageOptions(loadedState.data, statuses)
      : loadedState.kind === "fail"
        ? stageOptions([], statuses)
        : null
  const rows = state.kind === "ok" ? state.data : []
  // The print and CSV hold the rows on screen (every filter, the finder and the sort applied); the
  // printed sheet also says which Estado / Confirmada filters were on.
  const filterNotes = [
    statuses.length
      ? `${t("statusFilter.label")}: ${statuses.map((s) => tRoot(`lifecycle.stage.${s}`)).join(", ")}`
      : null,
    params.confirmed !== null
      ? `${t("confirmedFilter.label")}: ${t(params.confirmed ? "confirmedFilter.yes" : "confirmedFilter.no")}`
      : null,
  ]
  const day = parseDayUTC(params.date)
  const dayText = day ? format.dateTime(day, "dayLong") : params.date
  const where = clinic
    ? (clinics.find((c) => c.id === clinic)?.name ?? "")
    : clinics.map((c) => c.name).join(", ")

  return (
    <PageContainer>
      <PageHeader title={t("title")} />
      {centerIds.map((id) => (
        <DayStream key={id} centerId={id} onInvalidate={res.refresh} />
      ))}

      <DayToolbar
        actions={
          // "Perdidas asignadas" (cmr-be #900) + Print/CSV under one Exportar menu, at the right end
          // of the date bar: the shared report bar. The table is the print target.
          <div className="flex items-center gap-2">
            <CallbackRequestsButton today={zoneNow.day} centers={clinics} open={callbacksOpen} onOpenChange={setCallbacksOpen} />
            <CallcenterMissedAssignedButton />
            <ReportActions
              target={printRef}
              title={t("title")}
              subtitle={[where, dayText, ...filterNotes]
                .filter(Boolean)
                .join(" · ")}
              fileParts={[t("title"), where, params.date]}
              disabled={rows.length === 0}
              menu
              csv={() =>
                dayListCsv(rows, {
                  t,
                  stage: (s) => (s ? tRoot(`lifecycle.stage.${s}`) : ""),
                  nowHHmm: isToday ? zoneNow.hhmm : null,
                  clinicNames,
                  formatBookedAt: (iso: string) => format.dateTime(new Date(iso), "dateAndTime"),
                  formatCancelledAt: (iso: string) => format.dateTime(new Date(iso), "dateAndTime"),
                  resolveReason: (reason: string) => (tRoot.has(reason) ? tRoot(reason) : reason),
                })
              }
            />
          </div>
        }
        date={params.date}
        today={zoneNow.day}
        onDate={(date) => setParams({ date })}
        clinics={clinics}
        clinic={clinic}
        onClinic={(c) => setParams({ clinic: c })}
        typeOptions={options}
        types={params.types}
        onTypes={(types) => setParams({ types })}
        bookedBy={bookedBy}
        onBookedBy={(id) => {
          setBookedBy(id)
          if (voiceBookerId && id === voiceBookerId) setCallbacksOpen(true)
        }}
        owner={owner}
        onOwner={setOwner}
        staff={staff ?? []}
        operators={operators ?? []}
        canBeMe={iAmBooker}
        canBeMeOperator={iAmOperator}
        includeCancelled={params.includeCancelled}
        onIncludeCancelled={(includeCancelled) =>
          setParams({ includeCancelled })
        }
        statusOptions={statusOptions}
        statuses={statuses}
        onStatuses={(statuses) => setParams({ statuses })}
        confirmed={params.confirmed}
        onConfirmed={(confirmed) => setParams({ confirmed })}
        search={query}
        onSearch={setQuery}
        kpis={
          <DayKpis
            rows={
              state.kind === "ok"
                ? state.data
                : state.kind === "fail"
                  ? "fail"
                  : null
            }
            nowHHmm={isToday ? zoneNow.hhmm : null}
          />
        }
      />

      <div ref={printRef}>
        <DayTable
          clinicNames={clinicNames}
          state={state}
          nowHHmm={isToday ? zoneNow.hhmm : null}
          onReload={res.reload}
          onChanged={res.refresh}
          sort={sort}
          today={zoneNow.day}
          onSort={(key) => {
            if (isDaySortKey(key)) setSort((s) => nextDaySort(s, key))
          }}
        />
      </div>
    </PageContainer>
  )
}

function uniqueById<T extends { id: string }>(list: T[]): T[] {
  return [...new Map(list.map((x) => [x.id, x])).values()]
}

// Arrivals, confirmations and moves from other screens: one clinic's appointment and session events
// refetch the list (the events carry no allowedActions, so a refetch, never a patch). One per clinic shown.
function DayStream({
  centerId,
  onInvalidate,
}: {
  centerId: string
  onInvalidate: () => void
}) {
  useCitaStream({ centroId: centerId, onInvalidate })
  return null
}
