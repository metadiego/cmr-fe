"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { FormFooter } from "@/components/kit/form-footer";
import { useAppointmentSheet } from "@/hooks/use-appointment-sheet";
import type { BookingResult } from "@/lib/agenda/booking/booking-result";
import { SendScheduleSmsButton } from "./send-schedule-sms-button";

// «Imprimir citas»: a preview of the letter page that comes out of the printer (owner, 29-dic-2026). The
// frame holds the printed document itself and «Imprimir» prints that frame, so what is seen is what is
// printed; the browser's own print window also saves it as a PDF.

/** A letter page at 96 px per inch, the size the browser lays the sheet out at. */
const PAGE = { width: 816, height: 1056 };

export function AppointmentPrintDialog({ result, onClose }: { result: BookingResult; onClose: () => void }) {
  const t = useTranslations("appointmentsBooking.result");
  const { patient, center } = result;
  const sheet = useAppointmentSheet(result);
  const [html, setHtml] = React.useState<string | null>(null);
  const loadSheet = React.useEffectEvent(() => sheet());
  React.useEffect(() => {
    let live = true;
    void loadSheet().then((h) => {
      if (live) setHtml(h);
    });
    return () => {
      live = false;
    };
  }, [result]);

  // The page shrinks to the width there is (a phone), never grows past its real size.
  const frame = React.useRef<HTMLIFrameElement>(null);
  const [room, setRoom] = React.useState<HTMLDivElement | null>(null);
  const [scale, setScale] = React.useState(1);
  React.useEffect(() => {
    if (!room) return;
    const fit = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / PAGE.width)));
    fit.observe(room);
    return () => fit.disconnect();
  }, [room]);
  // `load` fires once the logo is in, so it is on the page and not a blank box.
  const [ready, setReady] = React.useState(false);
  const [height, setHeight] = React.useState(PAGE.height);
  const onLoad = () => {
    setHeight(Math.max(PAGE.height, frame.current?.contentDocument?.documentElement.scrollHeight ?? 0));
    setReady(true);
  };
  const print = () => {
    const w = frame.current?.contentWindow;
    w?.focus();
    w?.print();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="flex max-h-[94dvh] flex-col gap-4 sm:max-w-4xl">
        <div className="min-w-0 pr-8">
          <DialogTitle className="text-lg">{t("previewTitle")}</DialogTitle>
          <DialogDescription className="truncate">
            <span className="font-medium text-foreground">{patient.name}</span>
            {patient.record && <> · {t("recordTag", { n: patient.record })}</>}
            {center.name && <> · {center.name}</>}
            {" · "}
            {t("upcomingTitle", { n: result.items.length })}
          </DialogDescription>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border bg-muted p-3">
          <div ref={setRoom} className="overflow-hidden" style={{ height: height * scale }}>
            {html === null ? (
              <Skeleton className="mx-auto h-full rounded-sm" style={{ width: PAGE.width * scale }} />
            ) : (
              <iframe
                ref={frame}
                title={t("previewTitle")}
                srcDoc={html}
                onLoad={onLoad}
                scrolling="no"
                className="mx-auto block origin-top-left rounded-sm border-0 bg-card shadow-sm"
                style={{ width: PAGE.width, height, transform: `scale(${scale})` }}
              />
            )}
          </div>
        </div>
        <FormFooter
          primary={{ label: t("print"), onClick: print }}
          submitting={!ready}
          submittingLabel={t("print")}
          onCancel={onClose}
          cancelLabel={t("close")}
          extra={<SendScheduleSmsButton result={result} centerId={center.id} />}
        />
      </DialogContent>
    </Dialog>
  );
}
