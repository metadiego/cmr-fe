"use client"

import * as React from "react"
import { useFormatter, useTranslations } from "next-intl"
import { toast } from "sonner"

import { confirmDayRow, getAppointmentsDay } from "@/lib/api/appointments-day"
import { checkInVisit } from "@/lib/api/visits"
import { toastError } from "@/lib/api/errors"
import type { EhrReadinessField } from "@/lib/api/ehr-integration"
import type { DayListRow } from "@/lib/appointments-day/day-list"
import { getDeskUnconfirmedLookahead } from "@/lib/api/centers"
import { parseDayUTC } from "@/lib/format/fecha"
import {
  canPresentNow,
  lookaheadDays,
  matchUnconfirmed,
  presentOutcome,
  type UnconfirmedPatient,
} from "@/lib/frontdesk/unconfirmed-finder"
import { useResource } from "@/hooks/use-resource"
import { useCitaStream } from "@/hooks/use-cita-stream"
import { Panel } from "@/components/kit/panel"
import { EhrReadinessModal } from "@/components/tablero/ehr-readiness-modal"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

type DayRow = DayListRow & { day: string }
type Entry = UnconfirmedPatient<DayRow>
type Gate = { entry: Entry; fields: EhrReadinessField[] }

// «Sin confirmar» under the patient-desk finder (owner 1-dec-2026, handoff
// docs/specs/buscador-del-mostrador-confirma-y-presenta.md): booked appointments AND therapy sessions that
// nobody confirmed never reach the desk, so typing a name or record also searches today's unconfirmed rows
// of the center (GET /appointments/day, both kinds) — one entry per patient, with every service of theirs.
// «Confirmar y presente» confirms each row, then makes ONE arrival through the desk's own check-in (POST
// /visits/check-in, the ONE door to present since 27-nov) for exactly those rows. What can be done comes
// from each row's `allowedActions`, the BE's own answer. A patient with missing data gets the SAME modal
// as Presente, then the check-in is retried; confirmed either way, so the patient is brought up in the
// desk. Look-ahead (cmr-be #785, `deskUnconfirmedLookaheadDays`, 0 = today only): the following N days
// are read ONLY while the box has text, debounced, one day after another, and cached for the session
// (the per-person rate limit is real); their rows are only confirmed, never checked in.
export function UnconfirmedMatches({
  query,
  centerId,
  date,
  today,
  onDone,
}: {
  query: string
  centerId: string | undefined
  date: string
  today: string
  onDone: (patientId: string, hasMedical: boolean) => void
}) {
  const t = useTranslations("patientDesk.unconfirmed")
  const tRoot = useTranslations()
  const active = !!centerId && date === today
  const res = useResource<DayListRow[]>(
    () =>
      active
        ? getAppointmentsDay(
            new URLSearchParams({ date, centerIds: centerId }),
            centerId
          )
        : Promise.resolve([]),
    [active, centerId, date]
  )
  useCitaStream({
    centroId: centerId ?? null,
    enabled: active,
    onInvalidate: res.refresh,
  })
  const look = useResource<number>(
    () => (active ? getDeskUnconfirmedLookahead(centerId) : Promise.resolve(0)),
    [active, centerId]
  )
  const aheadDays = React.useMemo(
    () => lookaheadDays(today, look.state.kind === "ok" ? look.state.data : 0),
    [today, look.state]
  )
  // Session cache of the look-ahead days, keyed center|day: state for rendering, a ref so the walk
  // in the effect knows what is already loaded without re-running on every load.
  const [ahead, setAhead] = React.useState<Record<string, DayListRow[]>>({})
  const loaded = React.useRef(new Set<string>())
  const cacheKey = (day: string) => `${centerId}|${day}`
  const loadDay = React.useCallback(
    async (day: string) => {
      if (!centerId) return
      const rows = await getAppointmentsDay(
        new URLSearchParams({ date: day, centerIds: centerId }),
        centerId
      )
      loaded.current.add(`${centerId}|${day}`)
      setAhead((prev) => ({ ...prev, [`${centerId}|${day}`]: rows }))
    },
    [centerId]
  )
  const searching = query.trim() !== ""
  React.useEffect(() => {
    if (!searching || aheadDays.length === 0) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      for (const day of aheadDays) {
        if (cancelled) return
        if (loaded.current.has(`${centerId}|${day}`)) continue
        try {
          await loadDay(day)
        } catch {
          return // a failed day stops the walk; the next search tries again
        }
      }
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searching, aheadDays, centerId, loadDay])
  const format = useFormatter()
  const [busy, setBusy] = React.useState<string | null>(null)
  const [gate, setGate] = React.useState<Gate | null>(null)

  const rows: DayRow[] = [
    ...(res.state.kind === "ok"
      ? res.state.data.map((r) => ({ ...r, day: date }))
      : []),
    ...aheadDays.flatMap((day) =>
      (ahead[cacheKey(day)] ?? []).map((r) => ({ ...r, day }))
    ),
  ]
  const entries = matchUnconfirmed(rows, query)
  const withPresent = (e: Entry) => canPresentNow(e.day, today) && e.canCheckIn

  async function present(e: Entry) {
    const ids = e.rows.map((r) => r.id)
    const out = presentOutcome(
      await checkInVisit(e.patientId, e.centerId, {
        date: e.day,
        appointmentIds: ids,
      }),
      ids
    )
    if (out.kind === "needsData") {
      setGate({ entry: e, fields: out.fields })
      return false
    }
    if (out.kind === "failed")
      toast.warning(
        out.reasons
          .map((f) =>
            f.labelKey && tRoot.has(f.labelKey)
              ? tRoot(f.labelKey)
              : (f.message ?? f.code)
          )
          .join(" · ")
      )
    return true
  }

  async function confirmAndPresent(e: Entry) {
    setBusy(`${e.day}|${e.patientId}`)
    try {
      for (const r of e.rows) await confirmDayRow(r)
      const finished = withPresent(e) ? await present(e) : true
      toast.success(
        t(withPresent(e) && finished ? "donePresent" : "doneConfirm")
      )
      // A future day's patient is not on today's desk: confirming is all there is to do.
      if (e.day !== today) await loadDay(e.day).catch(() => {})
      else {
        res.refresh()
        if (finished) onDone(e.patientId, e.hasMedical)
      }
    } catch (err) {
      toastError(err, tRoot)
      if (e.day !== today) await loadDay(e.day).catch(() => {})
      else res.refresh()
    } finally {
      setBusy(null)
    }
  }

  if (!active || (entries.length === 0 && !gate)) return null

  return (
    <>
      {entries.length > 0 && (
        <Panel title={t("title")} description={t("hint")}>
          <ul className="divide-y">
            {entries.map((e) => (
              <li
                key={`${e.day}|${e.patientId}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-sm"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {e.day !== today && (
                      <Badge
                        variant="secondary"
                        className="text-[11px] tabular-nums"
                      >
                        {format.dateTime(
                          parseDayUTC(e.day) ?? new Date(),
                          "dayWeekdayShort"
                        )}
                      </Badge>
                    )}
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {e.time ?? "—"}
                    </span>
                    <span className="truncate font-medium">
                      {e.name ?? "—"}
                    </span>
                    {e.record && (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        #{e.record}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {e.rows.map((r) => (
                      <Badge
                        key={r.id}
                        variant="outline"
                        className="gap-1 text-[11px]"
                      >
                        {r.time && (
                          <span className="text-muted-foreground tabular-nums">
                            {r.time}
                          </span>
                        )}
                        {r.serviceName ?? r.typeLabel ?? "—"}
                        {r.kind === "medical" && (
                          <span className="text-[10px] text-muted-foreground uppercase">
                            · {t(r.isNewPatientType ? "new" : "followUp")}
                          </span>
                        )}
                      </Badge>
                    ))}
                  </div>
                </div>
                {e.canConfirm && (
                  <Button
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => void confirmAndPresent(e)}
                  >
                    {busy === `${e.day}|${e.patientId}`
                      ? t("working")
                      : t(withPresent(e) ? "confirmAndPresent" : "confirm")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {gate && (
        <EhrReadinessModal
          pacienteId={gate.entry.patientId}
          faltantes={gate.fields}
          centroId={gate.entry.centerId}
          onCancel={() => {
            // Confirmed already: the desk shows them anyway, still waiting for Presente.
            const { patientId, hasMedical } = gate.entry
            setGate(null)
            onDone(patientId, hasMedical)
          }}
          onCompleted={() => {
            const e = gate.entry
            setGate(null)
            void (async () => {
              try {
                if (await present(e)) {
                  res.refresh()
                  onDone(e.patientId, e.hasMedical)
                }
              } catch (err) {
                toastError(err, tRoot)
              }
            })()
          }}
        />
      )}
    </>
  )
}
