"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import type { AssistantDailyReport } from "@/lib/api/callcenter-assistant-report";
import { CallbackRequestDoneDialog } from "@/components/appointments-day/callback-request-done-dialog";
import { CallbackRequestBookDialog } from "@/components/appointments-day/callback-request-book-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel, EmptyState, RecordTable, Th, Td, Stat, StatGrid } from "@/components/kit/panel";
import { formatPhone } from "@/lib/patients/phone-list";

type Report = Pick<AssistantDailyReport, "headline" | "appointments" | "pendingCallbacksTotal" | "priorityCallbacks" | "sms">;
type PriorityRow = NonNullable<Report["priorityCallbacks"]>[number];

/** The specialists' part of the daily report (cmr-be PR #1043), in the mail's own order. The BE does not
 *  return the sections' switches, so every part that has data is shown. */
export function AssistantReportSpecialists({ report, onChanged }: { report: Report; onChanged: () => void }) {
  return (
    <div className="space-y-4">
      {report.headline && <HeadlineCards headline={report.headline} />}
      {report.appointments && <AppointmentsPanel rows={report.appointments} />}
      {report.priorityCallbacks && (
        <PriorityPanel rows={report.priorityCallbacks} total={report.pendingCallbacksTotal ?? 0} onChanged={onChanged} />
      )}
      {report.sms && <SmsPanel sms={report.sms} />}
    </div>
  );
}

function HeadlineCards({ headline }: { headline: NonNullable<Report["headline"]> }) {
  const t = useTranslations("callcenter.assistantReport.specialists");
  return (
    <Panel title={t("headlineTitle")} description={t("headlineHelp")}>
      <StatGrid variant="cards" cols={3}>
        <Stat label={t("headline.booked")} value={headline.booked} tone="primary" />
        <Stat label={t("headline.rescheduled")} value={headline.rescheduled} />
        <Stat label={t("headline.confirmed")} value={headline.confirmed} />
        <Stat label={t("headline.callbacksCaptured")} value={headline.callbacksCaptured} />
        <Stat label={t("headline.locationSmsSent")} value={headline.locationSmsSent} />
      </StatGrid>
    </Panel>
  );
}

function AppointmentsPanel({ rows }: { rows: NonNullable<Report["appointments"]> }) {
  const t = useTranslations("callcenter.assistantReport.specialists");
  const tRoot = useTranslations();
  return (
    <Panel title={t("appointmentsTitle")} description={t("appointmentsHelp")}>
      {rows.length === 0 ? (
        <EmptyState>{t("appointmentsEmpty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("colDate")}</Th>
              <Th>{t("colPatient")}</Th>
              <Th>{t("colCenter")}</Th>
              <Th>{t("colType")}</Th>
              <Th>{t("colResult")}</Th>
            </>
          }
        >
          {rows.map((a) => (
            <tr key={a.appointmentId} className="border-t">
              <Td className="tabular-nums whitespace-nowrap">
                {a.date}
                {a.time ? ` ${a.time}` : ""}
              </Td>
              <Td>
                {a.patientId ? (
                  <Link href={`/scheduling/appointments?patient=${encodeURIComponent(a.patientId)}`} className="hover:underline">
                    {a.patientName ?? "—"}
                  </Link>
                ) : (
                  <span>{a.patientName ?? (a.phone ? formatPhone(a.phone) : "—")}</span>
                )}
              </Td>
              <Td>{a.centerName ?? "—"}</Td>
              <Td>
                {a.typeName ?? "—"}
                <span className="ml-2 text-xs text-muted-foreground">{tRoot.has(a.visitLabelKey) ? tRoot(a.visitLabelKey) : ""}</span>
              </Td>
              <Td>
                <span className="flex flex-wrap items-center gap-1">
                  <Badge variant="outline">{tRoot.has(a.kindLabelKey) ? tRoot(a.kindLabelKey) : a.kind}</Badge>
                  {a.fromSms && <Badge variant="secondary">{t("fromSms")}</Badge>}
                </span>
              </Td>
            </tr>
          ))}
        </RecordTable>
      )}
    </Panel>
  );
}

function PriorityPanel({ rows, total, onChanged }: { rows: PriorityRow[]; total: number; onChanged: () => void }) {
  const t = useTranslations("callcenter.assistantReport.specialists");
  const tRoot = useTranslations();
  const [doneFor, setDoneFor] = React.useState<PriorityRow | null>(null);
  const [bookFor, setBookFor] = React.useState<PriorityRow | null>(null);
  return (
    <Panel title={t("priorityTitle")} description={t("priorityHelp", { total })}>
      {rows.length === 0 ? (
        <EmptyState>{t("priorityEmpty")}</EmptyState>
      ) : (
        <ol className="divide-y">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs tabular-nums text-muted-foreground">#{r.rank}</span>
                  <span className="text-sm font-semibold text-foreground">{r.name ?? formatPhone(r.number) ?? r.number}</span>
                  <Badge variant={r.priority === "lost_booking" ? "destructive" : "outline"}>
                    {tRoot.has(r.priorityLabelKey) ? tRoot(r.priorityLabelKey) : r.priority}
                  </Badge>
                  {r.outcomeLabelKey && tRoot.has(r.outcomeLabelKey) && <Badge variant="secondary">{tRoot(r.outcomeLabelKey)}</Badge>}
                </div>
                <p className="text-xs tabular-nums text-muted-foreground">{formatPhone(r.number) ?? r.number}</p>
                {r.reason && <p className="text-sm text-foreground">{r.reason}</p>}
                {r.summary && <p className="text-sm text-muted-foreground">{r.summary}</p>}
                {r.transcriptExcerpt.length > 0 && (
                  <p className="whitespace-pre-line text-xs text-muted-foreground">{r.transcriptExcerpt.join("\n")}</p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button variant="outline" size="sm" onClick={() => setBookFor(r)}>
                  {t("book")}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDoneFor(r)}>
                  {t("done")}
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {doneFor && (
        <CallbackRequestDoneDialog
          key={doneFor.id}
          item={{ id: doneFor.id }}
          onClose={() => setDoneFor(null)}
          onChanged={onChanged}
        />
      )}
      {bookFor && (
        <CallbackRequestBookDialog item={{ number: bookFor.number }} onClose={() => setBookFor(null)} />
      )}
    </Panel>
  );
}

function SmsPanel({ sms }: { sms: NonNullable<Report["sms"]> }) {
  const t = useTranslations("callcenter.assistantReport.specialists");
  const tSms = useTranslations("callcenter.sms");
  return (
    <Panel title={t("smsTitle")} description={t("smsHelp")}>
      <StatGrid variant="cards" cols={4}>
        <Stat label={t("sms.followupSent")} value={sms.followupSent} />
        <Stat label={t("sms.followupFailed")} value={sms.followupFailed} tone={sms.followupFailed > 0 ? "danger" : undefined} />
        <Stat label={t("sms.inbound")} value={sms.inbound} />
        <Stat label={t("sms.bookedFromSms")} value={sms.bookedFromSms} tone="primary" />
      </StatGrid>
      {sms.conversations.length === 0 ? (
        <EmptyState>{tSms("empty")}</EmptyState>
      ) : (
        <ul className="mt-4 divide-y">
          {sms.conversations.map((c) => (
            <li key={c.number} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{c.patientName ?? formatPhone(c.number) ?? c.number}</span>
                <span className="block truncate text-xs text-muted-foreground">{c.lastMessage ?? tSms("location")}</span>
              </span>
              {c.needsAction && <Badge variant="warning">{tSms("reply")}</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
