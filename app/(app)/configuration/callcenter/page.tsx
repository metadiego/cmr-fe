"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon } from "@hugeicons/core-free-icons"

import {
  listCallcenterChannels,
  createCallcenterChannel,
  updateCallcenterChannel,
  getCallcenterSettings,
  updateCallcenterSettings,
  type CallcenterChannel,
} from "@/lib/api/callcenter"
import {
  isValidDayRange,
  isValidHHMM,
  isValidLagAlertMinutes,
  isValidMinCallsForRate,
  settingsCenter,
  WEEKDAYS,
} from "@/lib/comunicaciones/callcenter-settings-form"
import { getMyCentros, type Centro } from "@/lib/api/centers"
import { shortCenterNames } from "@/lib/centers/short-names"
import { getActiveCentro } from "@/lib/tenant"
import { toastError } from "@/lib/api/errors"
import { missingFields } from "@/lib/forms/missing"
import { useResource } from "@/hooks/use-resource"
import { ConfigGuard } from "@/components/configuracion/config-guard"
import { CallcenterMissedDistributionPanel } from "@/components/comunicaciones/callcenter/callcenter-missed-distribution-panel"
import {
  Panel,
  EmptyState,
  ErrorState,
  LoadingPanel,
} from "@/components/kit/panel"
import { PageContainer, PageHeader } from "@/components/ui/page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { SegmentedControl } from "@/components/kit/segmented-control"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { TimePicker } from "@/components/ui/time-picker"
import { FormSheet } from "@/components/kit/form-sheet"
import { FormFooter } from "@/components/kit/form-footer"
import { Field } from "@/components/kit/field"
import { useSubmit } from "@/components/kit/use-submit"

// Admin for the Call Center's own catalogue (cmr-be #717/#718, handoff-callcenter-en-comunicaciones):
// which number belongs to which marketing channel, and the hours/lag-alert threshold the dashboard's
// push-health banner uses. One call center (cmr-be docs/specs/callcenter-redesign.md §2): the lines are
// one list, with no center to pick. The settings are still kept per center until cmr-be
// callcenter-redesign PR 2 makes them one set; until then the settings panel says which center it shows.
export default function CallcenterConfigPage() {
  const t = useTranslations("callcenterConfig")

  return (
    <ConfigGuard permiso="callcenter.admin">
      <PageContainer>
        <PageHeader title={t("title")} description={t("help")} />
        <ChannelsPanel />
        <SettingsPanel />
        <CallcenterMissedDistributionPanel />
      </PageContainer>
    </ConfigGuard>
  )
}

function ChannelsPanel() {
  const t = useTranslations("callcenterConfig")
  const { state, reload } = useResource<CallcenterChannel[]>(
    () => listCallcenterChannels(),
    []
  )
  const [editing, setEditing] = React.useState<
    CallcenterChannel | "new" | null
  >(null)
  const channels = state.kind === "ok" ? state.data : []

  return (
    <>
      <Panel
        title={t("channelsTitle")}
        actions={
          <Button size="sm" onClick={() => setEditing("new")}>
            <HugeiconsIcon icon={Add01Icon} className="size-4" />
            {t("newChannel")}
          </Button>
        }
      >
        {state.kind === "loading" && <LoadingPanel rows={3} />}
        {state.kind === "fail" && <ErrorState message={state.message} />}
        {state.kind === "ok" && channels.length === 0 && (
          <EmptyState>{t("channelsEmpty")}</EmptyState>
        )}
        {channels.length > 0 && (
          <div className="divide-y">
            {channels.map((c) => (
              <ChannelRow
                key={c.id}
                channel={c}
                onEdit={() => setEditing(c)}
                onChanged={reload}
              />
            ))}
          </div>
        )}
      </Panel>

      {editing && (
        <ChannelFormSheet
          channel={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
    </>
  )
}

function ChannelRow({
  channel,
  onEdit,
  onChanged,
}: {
  channel: CallcenterChannel
  onEdit: () => void
  onChanged: () => void
}) {
  const t = useTranslations("callcenterConfig")
  const tRoot = useTranslations()
  const [busy, setBusy] = React.useState(false)

  async function toggleActive(v: boolean) {
    setBusy(true)
    try {
      await updateCallcenterChannel(channel.id, { active: v })
      toast.success(t("channelUpdated"))
      onChanged()
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{channel.number}</p>
        <p className="truncate text-xs text-muted-foreground">
          {t.has(`channelName.${channel.channel}`)
            ? t(`channelName.${channel.channel}`)
            : channel.channel}
          {channel.pbx && <> · {channel.pbx}</>}
          {channel.defaultForPbx && <> · {t("defaultForPbx")}</>}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={onEdit}>
        {t("edit")}
      </Button>
      <Switch
        checked={channel.active}
        disabled={busy}
        onCheckedChange={toggleActive}
        aria-label={t("active")}
      />
    </div>
  )
}

function ChannelFormSheet({
  channel,
  onClose,
  onSaved,
}: {
  channel: CallcenterChannel | null
  onClose: () => void
  onSaved: () => void
}) {
  const t = useTranslations("callcenterConfig")
  const [number, setNumber] = React.useState(channel?.number ?? "")
  const [channelValue, setChannelValue] = React.useState(
    channel?.channel ?? "facebook"
  )
  const [labelKey, setLabelKey] = React.useState(channel?.labelKey ?? "")
  const [pbx, setPbx] = React.useState(channel?.pbx ?? "")
  const [defaultForPbx, setDefaultForPbx] = React.useState(
    channel?.defaultForPbx ?? false
  )

  const missing = missingFields([
    [t("number"), !!number.trim()],
    [t("channelValue"), !!channelValue.trim()],
  ])
  // cmr-be §3: `defaultForPbx` needs a `pbx` to be the default OF — the BE's own 400
  // (callcenter.default_line_needs_pbx) catches this too, this just surfaces it before submitting.
  const reason =
    defaultForPbx && !pbx.trim() ? t("defaultForPbxNeedsPbx") : null

  const { submitting, submit } = useSubmit(
    async () => {
      const payload = {
        number: number.trim(),
        channel: channelValue.trim(),
        labelKey: labelKey.trim() || undefined,
        pbx: pbx.trim() || undefined,
        defaultForPbx,
      }
      if (channel) {
        await updateCallcenterChannel(channel.id, payload)
      } else {
        await createCallcenterChannel(payload)
      }
    },
    {
      successMessage: channel ? t("channelUpdated") : t("channelCreated"),
      onSuccess: onSaved,
    }
  )

  return (
    <FormSheet
      open
      onOpenChange={(v) => !v && onClose()}
      size="sm"
      title={channel ? t("editChannel") : t("newChannel")}
      missing={missing}
      blocked={!!reason}
      reason={reason}
      submitting={submitting}
      onSubmit={() => submit()}
    >
      <Field label={t("number")} htmlFor="cc-ch-number" required>
        <Input
          id="cc-ch-number"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
      </Field>
      <Field
        label={t("channelValue")}
        htmlFor="cc-ch-channel"
        hint={t("channelValueHint")}
        required
      >
        <Input
          id="cc-ch-channel"
          value={channelValue}
          onChange={(e) => setChannelValue(e.target.value)}
        />
      </Field>
      <Field label={t("labelKeyOptional")} htmlFor="cc-ch-labelkey">
        <Input
          id="cc-ch-labelkey"
          value={labelKey}
          onChange={(e) => setLabelKey(e.target.value)}
        />
      </Field>
      <Field label={t("pbxOptional")} htmlFor="cc-ch-pbx" hint={t("pbxHint")}>
        <Input
          id="cc-ch-pbx"
          value={pbx}
          onChange={(e) => setPbx(e.target.value)}
        />
      </Field>
      <Field label={t("defaultForPbx")} htmlFor="cc-ch-default-pbx">
        <Switch
          id="cc-ch-default-pbx"
          checked={defaultForPbx}
          onCheckedChange={setDefaultForPbx}
        />
      </Field>
    </FormSheet>
  )
}

function SettingsPanel() {
  const t = useTranslations("callcenterConfig")
  const centers = useResource<Centro[]>(() => getMyCentros(), [])
  const [picked, setPicked] = React.useState<string | null>(null)
  const list = centers.state.kind === "ok" ? centers.state.data : []
  const center = settingsCenter(list, getActiveCentro(), picked)

  return (
    <Panel
      title={t("settingsTitle")}
      actions={
        list.length > 1 && center ? (
          <CenterChoice centers={list} value={center} onChange={setPicked} />
        ) : null
      }
    >
      {centers.state.kind === "loading" && <LoadingPanel rows={3} />}
      {centers.state.kind === "fail" && (
        <ErrorState message={centers.state.message} />
      )}
      {centers.state.kind === "ok" && !center && (
        <EmptyState>{t("sinCentro")}</EmptyState>
      )}
      {center && <CenterSettings key={center} center={center} />}
    </Panel>
  )
}

/** Which center's settings the panel shows (kept per center until cmr-be callcenter-redesign PR 2). */
function CenterChoice({
  centers,
  value,
  onChange,
}: {
  centers: readonly Centro[]
  value: string
  onChange: (id: string) => void
}) {
  const t = useTranslations("callcenterConfig")
  const names = shortCenterNames(centers.map((c) => c.name))
  const options = centers.map((c, i) => ({ value: c.id, label: names[i] }))
  if (options.length <= 3)
    return (
      <SegmentedControl
        options={options}
        value={value}
        onChange={onChange}
        ariaLabel={t("settingsCenter")}
        className="w-auto"
      />
    )
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-8 w-44" aria-label={t("settingsCenter")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function CenterSettings({ center }: { center: string }) {
  const { state, refresh } = useResource(
    () => getCallcenterSettings(center),
    [center]
  )

  if (state.kind === "loading") return <LoadingPanel rows={3} />
  if (state.kind === "fail") return <ErrorState message={state.message} />
  if (state.kind !== "ok") return null

  return (
    <SettingsForm centro={center} settings={state.data} onSaved={refresh} />
  )
}

function SettingsForm({
  centro,
  settings,
  onSaved,
}: {
  centro: string
  settings: {
    timeZone: string
    hours: { days: number[]; start: string; end: string }
    lagAlertMinutes: number
    minCallsForRate: number
  }
  onSaved: () => void
}) {
  const t = useTranslations("callcenterConfig")
  const [days, setDays] = React.useState<number[]>(settings.hours.days)
  const [start, setStart] = React.useState(settings.hours.start)
  const [end, setEnd] = React.useState(settings.hours.end)
  const [lagAlertMinutes, setLagAlertMinutes] = React.useState(
    String(settings.lagAlertMinutes)
  )
  const [minCallsForRate, setMinCallsForRate] = React.useState(
    String(settings.minCallsForRate)
  )
  const [timeZone, setTimeZone] = React.useState(settings.timeZone)

  function toggleDay(d: number) {
    setDays((ds) =>
      ds.includes(d)
        ? ds.filter((x) => x !== d)
        : [...ds, d].sort((a, b) => a - b)
    )
  }

  const lagN = Number(lagAlertMinutes)
  const minCallsN = Number(minCallsForRate)
  const missing = missingFields([
    [t("hours"), days.length > 0],
    [t("timeZone"), !!timeZone.trim()],
  ])
  const invalidRange = !isValidDayRange(start, end)
  const invalidLag = !isValidLagAlertMinutes(lagN)
  const invalidMinCalls = !isValidMinCallsForRate(minCallsN)
  const reason = invalidRange
    ? t("rangeInvalid")
    : invalidLag
      ? t("lagInvalid")
      : invalidMinCalls
        ? t("minCallsForRateInvalid")
        : null
  const blocked = invalidRange || invalidLag || invalidMinCalls

  const { submitting, submit } = useSubmit(
    async () => {
      await updateCallcenterSettings(centro, {
        hours: { days, start, end },
        lagAlertMinutes: lagN,
        minCallsForRate: minCallsN,
        timeZone: timeZone.trim(),
      })
    },
    { successMessage: t("settingsSaved"), onSuccess: onSaved }
  )

  return (
    <div className="space-y-4 p-5">
      <Field label={t("hours")}>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((w) => (
            <button
              key={w.value}
              type="button"
              onClick={() => toggleDay(w.value)}
              className={
                "rounded-md border px-2.5 py-1.5 text-xs font-medium " +
                (days.includes(w.value)
                  ? "border-primary bg-primary/10"
                  : "hover:bg-muted")
              }
            >
              {t(`weekday.${w.labelKey}`)}
            </button>
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("startHour")}
          htmlFor="cc-start"
          error={!isValidHHMM(start) ? t("timeInvalid") : null}
        >
          <TimePicker
            id="cc-start"
            value={start}
            onChange={setStart}
            aria-invalid={!isValidHHMM(start)}
          />
        </Field>
        <Field
          label={t("endHour")}
          htmlFor="cc-end"
          error={!isValidHHMM(end) ? t("timeInvalid") : null}
        >
          <TimePicker
            id="cc-end"
            value={end}
            onChange={setEnd}
            aria-invalid={!isValidHHMM(end)}
          />
        </Field>
      </div>

      <Field
        label={t("lagAlertMinutes")}
        htmlFor="cc-lag"
        hint={t("lagAlertMinutesHint")}
      >
        <Input
          id="cc-lag"
          type="number"
          min={5}
          max={720}
          value={lagAlertMinutes}
          aria-invalid={invalidLag}
          onChange={(e) => setLagAlertMinutes(e.target.value)}
        />
      </Field>

      <Field
        label={t("minCallsForRate")}
        htmlFor="cc-min-calls"
        hint={t("minCallsForRateHint")}
      >
        <Input
          id="cc-min-calls"
          type="number"
          min={1}
          max={1000}
          value={minCallsForRate}
          aria-invalid={invalidMinCalls}
          onChange={(e) => setMinCallsForRate(e.target.value)}
        />
      </Field>

      <Field
        label={t("timeZone")}
        htmlFor="cc-tz"
        hint={t("timeZoneHint")}
        required
      >
        <Input
          id="cc-tz"
          value={timeZone}
          onChange={(e) => setTimeZone(e.target.value)}
        />
      </Field>

      <FormFooter
        primary={{ label: t("save"), onClick: () => submit() }}
        missing={missing}
        reason={reason}
        blocked={blocked}
        submitting={submitting}
      />
    </div>
  )
}
