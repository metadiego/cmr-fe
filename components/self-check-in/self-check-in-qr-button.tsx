"use client";

import * as React from "react";
import QRCode from "qrcode";
import { useFormatter, useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { QrCode01Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { getSelfCheckInQr, getSelfCheckInSettings } from "@/lib/api/self-check-in";
import { apiErrorLabel } from "@/lib/api/errors";
import { parseDayUTC } from "@/lib/format/fecha";
import { buildReportHtml } from "@/lib/reports/print-document";
import { selfCheckInQrBodyHtml } from "@/lib/self-check-in/print-qr";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

const REPORT_LOGO = "/img/logo_cmr.png";
// Square mark (the "C" ring), cropped from the official logo without distortion, 512×512 on white —
// the owner's own asset (cmr-fe/.personal/logo_cmr_mark.png), copied in for this exact purpose; the
// report letterhead's logo_cmr.png is a 600×266 wordmark and would need squashing or cropping to fit.
const QR_LOGO = "/img/logo_cmr_mark.png";
// High-res + max error correction: the sheet gets taped at the entrance and scanned from a few
// different phones a day, so a slightly scuffed or glare-lit print must still decode cleanly. Level H
// tolerates ~30% damage; jsqr-verified (scratch, 01-dic-2026) that a 900px/margin-2/H code still
// decodes with a 15%-area center patch blanked out, and again with the real logo composited at 20%.
const QR_PIXELS = 900;
// The TOTAL white box (logo + its own margin) stays at <=20% of the QR's side — owner's instruction —
// not the logo alone, since the margin is what keeps the surrounding modules readable right to its edge.
const QR_LOGO_BOX_RATIO = 0.2;

// «Imprimir QR del día», rediseño "súper PRO" (cmr-be #798, handoff
// .personal/handoff-qr-imprimible-pro.md): recepción imprime UNA hoja por día que un paciente escanea
// para avisar que llegó, sin tableta. 404 (labelKey selfCheckIn.off) cuando el centro no lo tiene
// encendido — el botón sigue visible (no hay forma de saber de antemano sin pedirlo) y el error se
// explica en el toast.
export function SelfCheckInQrButton({
  centerId,
  centerName,
  count,
  onBadgeClick,
}: {
  centerId: string | undefined;
  centerName: string;
  /** Today's self check-in count (cmr-be #802); hidden when 0/undefined. Clicking the ICON still prints. */
  count?: number;
  /** Owner, 02-dic-2026: clicking the BADGE (not the icon) filters the list to today's self check-ins
   * instead of printing — a separate sibling button, not nested (two interactive elements can't nest). */
  onBadgeClick?: () => void;
}) {
  const t = useTranslations("selfCheckIn");
  const tRoot = useTranslations();
  const format = useFormatter();
  const [busy, setBusy] = React.useState(false);

  async function printQr() {
    if (!centerId || busy) return;
    setBusy(true);
    try {
      const [qr, settings] = await Promise.all([getSelfCheckInQr(centerId), getSelfCheckInSettings(centerId)]);
      const identifier = settings.find((s) => s.clinicId === centerId)?.selfCheckInIdentifier ?? "record";
      const url = `${window.location.origin}${qr.path}`;
      const qrDataUrl = await qrWithLogoDataUrl(url);
      const day = parseDayUTC(qr.date);
      const dateLabel = day ? format.dateTime(day, "dayWeekdayLong") : qr.date;
      printHtml(
        buildReportHtml({
          title: centerName,
          subtitle: t("qrPrintTitle"),
          bodyHtml: selfCheckInQrBodyHtml({
            headline: t("qrPrintHeadline"),
            subheadline: t("qrPrintSubheadline"),
            qrDataUrl,
            shortUrl: url.replace(/^https?:\/\//, ""),
            steps: [t("qrPrintStep1"), t(identifier === "record" ? "qrPrintStep2Record" : "qrPrintStep2Phone"), t("qrPrintStep3")],
            validToday: t("qrPrintValidToday", { date: dateLabel }),
            firstVisitNote: t("qrPrintFirstVisit"),
          }),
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
    <div className="relative inline-flex">
      <Tooltip content={t("printQr")}>
        <Button variant="outline" size="icon-sm" onClick={printQr} disabled={!centerId || busy} aria-label={t("printQr")}>
          <HugeiconsIcon icon={QrCode01Icon} className="size-4" />
        </Button>
      </Tooltip>
      {!!count && (
        <Tooltip content={t("filterTooltip")}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBadgeClick?.();
            }}
            aria-label={t("filterTooltip")}
            className="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground hover:bg-primary/80"
          >
            {count}
          </button>
        </Tooltip>
      )}
    </div>
  );
}

// QR at QR_PIXELS/level-H, with the CMR mark composited dead center in its own white box. Canvas-only
// (no DOM in `node --test`, so this never gets a unit test — same as printHtml below); correctness is
// verified out-of-band (scratch script + jsqr, see the comment above). A logo load/draw failure must
// never block printing: the plain QR (still perfectly scannable on its own) is the fallback.
async function qrWithLogoDataUrl(url: string): Promise<string> {
  const canvas = document.createElement("canvas");
  await QRCode.toCanvas(canvas, url, { width: QR_PIXELS, margin: 2, errorCorrectionLevel: "H" });
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.toDataURL("image/png");
  try {
    const logo = await loadImage(`${window.location.origin}${QR_LOGO}`);
    const boxSize = Math.round(QR_PIXELS * QR_LOGO_BOX_RATIO);
    const pad = Math.round(boxSize * 0.12);
    const logoSize = boxSize - pad * 2;
    const boxPos = (QR_PIXELS - boxSize) / 2;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(boxPos, boxPos, boxSize, boxSize);
    ctx.drawImage(logo, boxPos + pad, boxPos + pad, logoSize, logoSize);
  } catch {
    /* no logo this time — the plain QR underneath still decodes fine */
  }
  return canvas.toDataURL("image/png");
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image failed to load: ${src}`));
    img.src = src;
  });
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
