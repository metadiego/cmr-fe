"use client"

import { useTranslations } from "next-intl"

import { FilterPill } from "@/components/patient-desk/filter-pill"
import { consultSubtypeLabel, type ServiceOfTheDay } from "@/components/patient-desk/service-filter-dropdown"
import type { DeskListView } from "@/hooks/use-desk-lists-today"
import type { PatientKind } from "@/lib/frontdesk/patient-day"

// Every dismissible "filtering by X" chip patient-desk's toolbar can show at once — service, consult
// subtype, self-check-in, one desk list. Pulled out of patient-desk.tsx (which was about to clear its
// 600-line ceiling) rather than split for its own sake: these four are the exact same shape/behavior
// (a FilterPill + its own clear callback), just different label lookups.
export function ActiveFilterPills({
  kind,
  serviceFilter,
  serviceArrivedPending,
  servicesToday,
  onClearService,
  consultSubtypeFilter,
  consultSubtypes,
  onClearConsultSubtype,
  selfCheckInFilter,
  onClearSelfCheckIn,
  noInvoiceFilter,
  onClearNoInvoice,
  deskListFilter,
  deskLists,
  onClearDeskList,
}: {
  kind: PatientKind
  serviceFilter: string | null
  serviceArrivedPending: boolean
  servicesToday: ServiceOfTheDay[]
  onClearService: () => void
  consultSubtypeFilter: string | null
  consultSubtypes: Parameters<typeof consultSubtypeLabel>[0][]
  onClearConsultSubtype: () => void
  selfCheckInFilter: boolean
  onClearSelfCheckIn: () => void
  noInvoiceFilter: boolean
  onClearNoInvoice: () => void
  deskListFilter: string | null
  deskLists: DeskListView[]
  onClearDeskList: () => void
}) {
  const t = useTranslations("patientDesk")
  const tRoot = useTranslations()
  return (
    <>
      {kind === "services" && serviceFilter && (
        <FilterPill
          destructive={serviceArrivedPending}
          onClear={onClearService}
          label={t(serviceArrivedPending ? "filteringByPending" : "filteringBy", {
            name: servicesToday.find((s) => s.serviceId === serviceFilter)?.name ?? serviceFilter,
          })}
        />
      )}
      {kind === "consultation" && consultSubtypeFilter && (
        <FilterPill
          onClear={onClearConsultSubtype}
          label={t("filteringBy", {
            name: (() => {
              const s = consultSubtypes.find((x) => x.slug === consultSubtypeFilter)
              return s ? consultSubtypeLabel(s, t, tRoot) : consultSubtypeFilter
            })(),
          })}
        />
      )}
      {selfCheckInFilter && <FilterPill onClear={onClearSelfCheckIn} label={t("filteringBySelfCheckIn")} />}
      {noInvoiceFilter && <FilterPill onClear={onClearNoInvoice} label={t("filteringByNoInvoice")} />}
      {deskListFilter && (
        <FilterPill
          onClear={onClearDeskList}
          label={(() => {
            const l = deskLists.find((x) => x.slug === deskListFilter)
            return l ? (tRoot.has(l.labelKey) ? tRoot(l.labelKey) : l.slug) : deskListFilter
          })()}
        />
      )}
    </>
  )
}
