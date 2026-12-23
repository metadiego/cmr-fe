"use client";

import { useFormatter, useTranslations } from "next-intl";

import type { CountReportRow } from "@/lib/api/inventory-count-reports";
import { countReportIssueCount } from "@/lib/inventario/count-reports";
import { formatFechaSolo } from "@/lib/format/fecha";
import { StatusBadge } from "@/components/kit/status-badge";
import { Th, Td } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

// One report's detail: the nurse's original text next to what the LLM read out of it and how that
// compares to the kardex (cmr-be #962). Side-by-side so a reviewer never has to hold the raw text in
// their head while reading the parsed table — read one, check the other, right there.
export function CountReportDetail({ report }: { report: CountReportRow }) {
  const t = useTranslations("inventoryCountReports");
  const format = useFormatter();
  const comparison = report.comparison;
  const issues = countReportIssueCount(comparison);

  const num = (v: number | null) => (v == null ? "—" : format.number(v, { maximumFractionDigits: 2 }));

  return (
    <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-6xl">
      <SheetHeader className="border-b px-6 py-4">
        <SheetTitle className="flex flex-wrap items-center gap-2">
          {report.clinicName}
          <StatusBadge kind="countReport" value={report.status} />
          {issues > 0 && (
            <Badge variant="warning">{t("issuesCount", { count: issues })}</Badge>
          )}
        </SheetTitle>
        <p className="text-xs text-muted-foreground">
          {report.source === "whatsapp" ? t("source.whatsapp") : t("source.email")} · {report.sender} ·{" "}
          {format.dateTime(new Date(report.receivedAt), "dateAndTime")} · {t("businessDay")}:{" "}
          {formatFechaSolo(report.businessDay)}
        </p>
      </SheetHeader>

      <div className="grid flex-1 grid-cols-1 gap-0 overflow-y-auto lg:grid-cols-2">
        <div className="space-y-3 border-b p-5 lg:border-r lg:border-b-0">
          <h3 className="text-sm font-semibold text-foreground">{t("originalText")}</h3>
          {report.subject && <p className="text-xs text-muted-foreground">{t("subject")}: {report.subject}</p>}
          <pre className="max-h-[60vh] overflow-y-auto rounded-md border bg-muted/30 p-3 text-xs whitespace-pre-wrap">
            {report.body || t("noBody")}
          </pre>
          {report.rejectionReason && (
            <p className="text-xs text-destructive">{t("rejectionReason")}: {report.rejectionReason}</p>
          )}
          {report.error && <p className="text-xs text-destructive">{t("error")}: {report.error}</p>}
          {report.replySentAt && (
            <p className="text-xs text-muted-foreground">
              {t("replySentAt")}: {format.dateTime(new Date(report.replySentAt), "dateAndTime")}
              {report.replyRecipients.length ? ` · ${report.replyRecipients.join(", ")}` : ""}
            </p>
          )}
          {report.replyError && <p className="text-xs text-destructive">{t("replyError")}: {report.replyError}</p>}
        </div>

        <div className="space-y-5 p-5">
          {!comparison && <p className="text-sm text-muted-foreground">{t("noComparison")}</p>}
          {comparison && (
            <>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-foreground">{t("lines")}</h3>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <Th>{t("col.mention")}</Th>
                        <Th>{t("col.product")}</Th>
                        <Th right>{t("col.reportedUsed")}</Th>
                        <Th right>{t("col.systemApplied")}</Th>
                        <Th right>{t("col.usedDifference")}</Th>
                        <Th>{t("col.lineStatus")}</Th>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {comparison.lines.map((l, i) => (
                        <TableRow key={`${l.mention}-${i}`} className={l.status === "difference" ? "bg-warning/10" : l.status === "unmapped" ? "bg-destructive/10" : undefined}>
                          <Td>
                            {l.mention}
                            {l.note && <div className="text-xs text-muted-foreground">{l.note}</div>}
                          </Td>
                          <Td>{l.name ?? "—"}{l.sku ? ` · ${l.sku}` : ""}</Td>
                          <Td className="text-right tabular-nums">{num(l.reported.used)}</Td>
                          <Td className="text-right tabular-nums">{num(l.system.applied)}</Td>
                          <Td className="text-right tabular-nums">{num(l.usedDifference)}</Td>
                          <Td><StatusBadge kind="countReportLine" value={l.status} /></Td>
                        </TableRow>
                      ))}
                      {comparison.lines.length === 0 && (
                        <TableRow>
                          <Td colSpan={6} className="text-center text-muted-foreground">{t("noLines")}</Td>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {comparison.internalChecks.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">{t("internalChecks")}</h3>
                  <ul className="space-y-1 text-xs">
                    {comparison.internalChecks.map((c, i) => (
                      <li key={`${c.mention}-${i}`} className={c.ok ? "text-muted-foreground" : "text-destructive"}>
                        {c.mention} · {t(`checkKind.${c.kind}`)} · {num(c.start)} → {num(c.end)}
                        {!c.ok && ` (${t("expected")}: ${num(c.expectedEnd)})`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {comparison.systemOnly.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">{t("systemOnly")}</h3>
                  <ul className="space-y-1 text-xs text-warning-foreground">
                    {comparison.systemOnly.map((s, i) => (
                      <li key={`${s.sku}-${i}`}>{s.name ?? s.sku ?? "—"} · {num(s.applied)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {comparison.hints.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">{t("hints")}</h3>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {comparison.hints.map((h, i) => (
                      <li key={i}>{h.text}{h.record ? ` (#${h.record})` : ""}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </SheetContent>
  );
}
