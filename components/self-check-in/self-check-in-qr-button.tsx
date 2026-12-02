"use client";

import * as React from "react";
import QRCode from "qrcode";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { QrCode01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { getSelfCheckInQr } from "@/lib/api/self-check-in";
import { apiErrorLabel } from "@/lib/api/errors";
import { parseDayUTC } from "@/lib/format/fecha";
import { buildReportHtml } from "@/lib/reports/print-document";
import { selfCheckInQrBodyHtml } from "@/lib/self-check-in/print-qr";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

const REPORT_LOGO = "/img/logo_cmr.png";

// «Imprimir QR del día» (cmr-be #798, handoff .personal/handoff-autoregistro-qr-diario.md §FE.1):
// recepción imprime UNA hoja por día con el QR que el paciente escanea para avisar que llegó, sin
// tableta. 404 (labelKey selfCheckIn.off) cuando el centro no lo tiene encendido — el botón sigue
// visible (no hay forma de saber de antemano sin pedirlo) y el error se explica en el toast.
export function SelfCheckInQrButton({ centerId, centerName }: { centerId: string | undefined; centerName: string }) {
  const t = useTranslations("selfCheckIn");
  const tRoot = useTranslations();
  const format = useFormatter();
  const [busy, setBusy] = React.useState(false);

  async function printQr() {
    if (!centerId || busy) return;
    setBusy(true);
    try {
      const qr = await getSelfCheckInQr(centerId);
      const url = `${window.location.origin}${qr.path}`;
      const qrDataUrl = await QRCode.toDataURL(url, { width: 320, margin: 1 });
      const day = parseDayUTC(qr.date);
      const dateLabel = day ? format.dateTime(day, "dayWeekdayLong") : qr.date;
      printHtml(
        buildReportHtml({
          title: t("qrPrintTitle"),
          bodyHtml: selfCheckInQrBodyHtml({ centerName, dateLabel, instruction: t("qrPrintInstruction"), qrDataUrl }),
          logoUrl: `${window.location.origin}${REPORT_LOGO}`,
        }),
      );
    } catch (err) {
      toast.error(apiErrorLabel(err, tRoot));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Tooltip content={t("printQr")}>
      <Button variant="outline" size="icon-sm" onClick={printQr} disabled={!centerId || busy} aria-label={t("printQr")}>
        <HugeiconsIcon icon={QrCode01Icon} className="size-4" />
      </Button>
    </Tooltip>
  );
}

// Same hidden-iframe technique every report print uses (components/reports/report-actions.tsx):
// a popup is silently opened unfocused in modern browsers, so this never uses window.open.
function printHtml(html: string): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);
  const cleanup = () => iframe.remove();
  const doc = iframe.contentDocument;
  if (!doc) return cleanup();
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    const win = iframe.contentWindow;
    if (!win) return cleanup();
    win.onafterprint = cleanup;
    win.focus();
    win.print();
    setTimeout(cleanup, 60000);
  };
  const imgs = Array.from(doc.images ?? []);
  if (imgs.every((i) => i.complete)) go();
  else
    Promise.all(
      imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))),
    ).then(go);
}
