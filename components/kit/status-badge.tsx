"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";

// Status pill coloured by meaning: done = green, in progress / upcoming = blue, needs attention =
// amber, cancelled / voided = red. Labels come from the existing catalogues; unknown values show raw.
// A new status value gets its tone HERE, once, never a per-screen className.
type Tone = "success" | "info" | "warning" | "destructive" | "secondary";
const TONE: Record<string, Tone> = {
  // appointment lifecycle stages (cmr-be piece 4a: bookingStatus / careStatus, both kinds) and the
  // labels named after them (lib/lifecycle/stage-labels.ts)
  booked: "info",
  upcoming: "secondary",
  triage: "info",
  no_show: "destructive",
  confirmed: "info",
  arrived: "info",
  waiting: "info",
  called: "info",
  in_consultation: "info",
  in_therapy: "info",
  done: "success",
  not_served: "warning",
  cancelled: "destructive",
  rescheduled: "secondary",
  // invoices
  emitida: "success",
  borrador: "secondary",
  devuelta_parcial: "warning",
  devuelta_total: "destructive",
  anulada: "destructive",
  // treatment transfers
  aplicada: "success",
  pendiente: "warning",
  // stock transfers (cmr-be #818)
  recibida: "success",
  recibida_parcial: "warning",
  en_observacion: "warning",
  rechazada: "destructive",
  cancelada: "destructive",
  // login sessions
  open: "info",
  closed: "secondary",
  // format sheets filled on screen (GLP-1 nursing sheet)
  saved: "success",
  pending: "warning",
  // API keys (lib/api-keys/key-status.ts): never used = needs attention (the cleanup target)
  active: "success",
  inactive: "secondary",
  neverUsed: "warning",
  expired: "secondary",
  revoked: "destructive",
  // call center calls (cmr-be #717): "Atendida" = contestada (the handoff's own words)
  contestada: "success",
  perdida: "destructive",
  fallida: "destructive",
  ocupada: "warning",
  desconocido: "secondary",
  // patient duplicate guard rules (cmr-be #864): the same patient = red, the rest need a link or a reason = amber
  "same-person": "destructive",
  "same-name-and-birth-date": "destructive",
  "needs-family-link": "warning",
  "warn-phone": "warning",
  // Marypili (IA) call outcomes (cmr-be #892): "cancelled"/"confirmed"/"booked"/"rescheduled" already
  // have a tone above (appointment lifecycle); "transferred"/"ended" are neutral hand-offs.
  transferred: "secondary",
  ended: "secondary",
  // missed-assigned supervision row status (cmr-be #915): worked = done regardless of outcome,
  // resolved without a callback (booked another way, e.g. walked in) = still fine, untouched/expired
  // need attention.
  worked: "success",
  resolved_without_callback: "secondary",
  untouched: "warning",
  // therapy recipe «who attends» (cmr-be #909): undecided is flagged until the owner picks; «active» /
  // «inactive» above already colour the spot pools.
  undecided: "warning",
  // run states (running / failed / interrupted); done is already green above
  running: "info",
  failed: "destructive",
  interrupted: "warning",
  // inventory count-report ingest status (cmr-be #962): matched = all good, differences = needs a
  // look, rejected (unauthorized sender) = same tone as a duplicate-guard block, ignored = neutral
  // ("wasn't even a report"); `failed` (could not be read) already maps to destructive above.
  matched: "success",
  differences: "warning",
  rejected: "destructive",
  ignored: "secondary",
  // per-line comparison status inside a count report's detail (same cmr-be #962): match = fine,
  // difference = needs a look, unmapped = the nurse named something the center has no alias for yet.
  match: "success",
  difference: "warning",
  unmapped: "destructive",
  not_compared: "secondary",
  // reports about CMR itself (cmr-be docs/specs/issue-reports.md); done is already green above
  new: "warning",
  in_progress: "info",
  wont_do: "secondary",
  // switchboard change queue (cmr-be #981): `pending`/`failed` already have a tone above; `taken`
  // (the office agent picked it up but hasn't finished yet) is its own in-between state.
  taken: "info",
  // Marypili's daily report (cmr-be #986): a call's reason — `no_answer` is the one the report exists
  // to surface, hence red; `booked`/`confirmed`/`cancelled`/`transferred`/`rescheduled` below are
  // shared with the appointment-lifecycle/Marypili-outcome tones above (same meaning, reused on purpose).
  no_answer: "destructive",
  off_hours: "warning",
  holiday: "info",
  direct: "secondary",
  schedule_unknown: "warning",
  quick_hangup: "warning",
  info: "secondary",
  // Marypili call evaluation (handoff-informe-marypili-evaluacion.md): shared by both `handling`
  // (how well Marypili handled the call) and `offered` (whether a topic is in the catalogue) — same
  // yes/partly-or-unknown/no meaning either way.
  yes: "success",
  partly: "warning",
  no: "destructive",
  unknown: "secondary",
  info_only: "secondary",
  hung_up: "secondary",
  unresolved: "warning",
  // The missed counter's own segments (cmr-be PR #1014, docs/specs/callcenter-historia-del-numero.md):
  // `unattended` is the only truly actionable one (danger); `quick_hangup` already shares its tone with
  // the hangup-pattern badge above; the two recovered ones read as settled, same as `done`.
  unattended: "destructive",
  called_back: "success",
  answered_later: "success",
};
const LABEL_NS = {
  medicalStatus: "lifecycle.label.medical",
  therapyStatus: "lifecycle.label.therapy",
  invoice: "facturacionList.estado",
  transfer: "patients.transferTreatment.status",
  stockTransfer: "transferencias.estado",
  session: "auditSessions.status",
  sheet: "formSheet.home",
  apiKey: "admin.apiKeys.status",
  lifecycle: "lifecycle.stage",
  call: "callcenter.status",
  callOutcome: "callcenter.outcome",
  deskListBooking: "deskLists.status",
  duplicateRule: "patients.duplicate.rule",
  relationType: "patients.relationTypes.status",
  missedSupervisionRow: "callcenter.supervision.status",
  spotPool: "resources.setup.pools.status",
  recipeStaff: "resources.setup.recipes.staff",
  countReport: "inventory.countReport.status",
  countReportLine: "inventory.countReport.lineStatus",
  issueReport: "issueReports.statuses",
  switchboardChange: "callcenter.switchboard.changeStatus",
  assistantReportReason: "callcenter.assistantReport.reason",
  assistantReportResult: "callcenter.assistantReport.result",
  assistantReportOutcome: "callcenter.assistantReport.evaluation.outcome",
  assistantReportHandling: "callcenter.assistantReport.evaluation.handling",
  assistantReportOffered: "callcenter.assistantReport.evaluation.offered",
  missedVerdict: "callcenter.missedVerdict",
} as const;

export function StatusBadge({ kind, value }: { kind: keyof typeof LABEL_NS; value?: string | null }) {
  const t = useTranslations();
  if (!value) return <span className="text-muted-foreground">—</span>;
  const key = `${LABEL_NS[kind]}.${value}`;
  return <Badge variant={TONE[value] ?? "secondary"}>{t.has(key) ? t(key) : value}</Badge>;
}
