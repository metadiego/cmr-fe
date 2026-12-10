"use client"

import * as React from "react"
import { useFormatter, useTranslations } from "next-intl"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  Download04Icon,
  Mail01Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons"

import { toCsv } from "@/lib/caja/export"
import { buildReportHtml, reportFileName } from "@/lib/reports/print-document"
import { base64ToBytes } from "@/lib/frontdesk/day-summary"
import { toastError } from "@/lib/api/errors"
import type { ExportResult } from "@/lib/api/day-summary"
import { useMe } from "@/hooks/use-me"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { EmailReportDialog } from "@/components/reports/email-report-dialog"

// The house logo, same asset the cash and statistics reports print.
const REPORT_LOGO = "/img/logo_cmr.png"

// The report bar: Imprimir · CSV · Email. With `exporter` (a resource of the BE export engine, POST
// /export) the CSV comes from the BE and Email appears, both logged in /export/jobs; without it the CSV is
// built here from `csv` and there is no Email yet. One pattern for every report: the print goes to
// its own window with the same letterhead and footer (in place it printed blank: the shell isolates the
// thermal receipt), the CSV opens in Excel. `target` is the element whose visible content is the report.
export function ReportActions({
  target,
  title,
  subtitle,
  csv,
  fileParts,
  disabled,
  exporter,
  menu,
}: {
  target: React.RefObject<HTMLElement | null>
  title: string
  subtitle?: string
  /** Rows of the CSV (header first); omit to hide the button. */
  csv?: () => ReadonlyArray<ReadonlyArray<string | number>> | Promise<ReadonlyArray<ReadonlyArray<string | number>>>
  /** Pieces of the file name, e.g. [title, product, from, to]. */
  fileParts: string[]
  disabled?: boolean
  /** The BE export of this report: CSV download and PDF by email go through it (traceable). */
  exporter?: (
    format: "csv" | "pdf",
    channel: "download" | "email",
    destination?: string
  ) => Promise<ExportResult>
  /** One «Exportar» button whose menu holds Imprimir · CSV · Email, instead of one button each. */
  menu?: boolean
}) {
  const t = useTranslations("reports")
  const format = useFormatter()
  const me = useMe()
  const who = me.kind === "ok" ? (me.me.email ?? "") : ""

  function print() {
    const el = target.current
    // `target` can be unmounted for a screen the caller renders conditionally (Kardex "resumen
    // general" had no element wrapped in its print target at all — owner report, 30-nov-2026): say
    // so instead of a silent no-op, the same bug class the popup fix was shipped to stop repeating.
    if (!el) {
      toast.error(t("printNothingToPrint"))
      return
    }
    // A popup (`window.open`) used to carry the report: modern browsers silently open it as an
    // unfocused background tab (no error, `.focus()` ignored), so "Imprimir" looked dead in every
    // browser — not a blocker dialog, a tab the user never noticed. A hidden iframe in THIS tab
    // removes the popup entirely: `iframe.contentWindow.print()` prints only the iframe's own
    // document, so the print dialog appears right here, every time.
    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    iframe.setAttribute("aria-hidden", "true")
    document.body.appendChild(iframe)
    const cleanup = () => iframe.remove()
    const doc = iframe.contentDocument
    if (!doc) {
      cleanup()
      toast.error(t("printFailed"))
      return
    }
    const footer = t("printedBy", {
      who: who || "—",
      when: format.dateTime(new Date(), "dateAndTime"),
    })
    doc.open()
    doc.write(
      buildReportHtml({
        title,
        subtitle,
        bodyHtml: el.innerHTML,
        footer,
        logoUrl: `${window.location.origin}${REPORT_LOGO}`,
      })
    )
    doc.close()
    // Wait for the logo (and any image) so it is on the page, not a blank box.
    const go = () => {
      const win = iframe.contentWindow
      if (!win) return cleanup()
      win.onafterprint = cleanup
      win.focus()
      win.print()
      // Some browsers never fire onafterprint (print cancelled, no dialog shown at all): clean up anyway.
      setTimeout(cleanup, 60000)
    }
    const imgs = Array.from(doc.images ?? [])
    if (imgs.every((i) => i.complete)) go()
    else
      Promise.all(
        imgs.map((i) =>
          i.complete
            ? null
            : new Promise((r) => {
                i.onload = i.onerror = r
              })
        )
      ).then(go)
  }

  const [emailOpen, setEmailOpen] = React.useState(false)
  const [exporting, setExporting] = React.useState(false)
  const tRoot = useTranslations()

  async function exportCsv() {
    if (!exporter) return
    setExporting(true)
    try {
      const r = await exporter("csv", "download")
      const url = URL.createObjectURL(
        new Blob([base64ToBytes(r.base64)], { type: r.mime || "text/csv" })
      )
      const a = document.createElement("a")
      a.href = url
      a.download = `${reportFileName(...fileParts)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toastError(err, tRoot)
    } finally {
      setExporting(false)
    }
  }

  async function downloadCsv() {
    if (exporter) return void exportCsv()
    if (!csv) return
    // `csv` may fetch (every page of a paginated detail): a failure is a visible error, never a silent no-op.
    let rows: ReadonlyArray<ReadonlyArray<string | number>>
    setExporting(true)
    try {
      rows = await csv()
    } catch (err) {
      toastError(err, tRoot)
      return
    } finally {
      setExporting(false)
    }
    // BOM so Excel reads the accents as UTF-8.
    const blob = new Blob(["\uFEFF" + toCsv(rows)], {
      type: "text/csv;charset=utf-8;",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${reportFileName(...fileParts)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const emailDialog = exporter && emailOpen && (
    <EmailReportDialog
      open={emailOpen}
      onOpenChange={setEmailOpen}
      title={subtitle ? `${title} · ${subtitle}` : title}
      send={(to) => exporter("pdf", "email", to)}
    />
  )

  if (menu)
    return (
      <div className="no-print">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled || exporting}
            >
              <HugeiconsIcon icon={Download04Icon} className="size-4" />{" "}
              {t("export")}
              <HugeiconsIcon icon={ArrowDown01Icon} className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={print}>
              <HugeiconsIcon icon={PrinterIcon} className="size-4" />{" "}
              {t("print")}
            </DropdownMenuItem>
            {(csv || exporter) && (
              <DropdownMenuItem onSelect={() => void downloadCsv()}>
                <HugeiconsIcon icon={Download04Icon} className="size-4" />{" "}
                {t("csv")}
              </DropdownMenuItem>
            )}
            {exporter && (
              <DropdownMenuItem onSelect={() => setEmailOpen(true)}>
                <HugeiconsIcon icon={Mail01Icon} className="size-4" />{" "}
                {t("email")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {emailDialog}
      </div>
    )

  return (
    <div className="no-print flex gap-2">
      {(csv || exporter) && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void downloadCsv()}
          disabled={disabled || exporting}
        >
          <HugeiconsIcon icon={Download04Icon} className="size-4" /> {t("csv")}
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={print} disabled={disabled}>
        <HugeiconsIcon icon={PrinterIcon} className="size-4" /> {t("print")}
      </Button>
      {exporter && (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEmailOpen(true)}
            disabled={disabled}
          >
            <HugeiconsIcon icon={Mail01Icon} className="size-4" /> {t("email")}
          </Button>
          {emailDialog}
        </>
      )}
    </div>
  )
}
