"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Stethoscope02Icon } from "@hugeicons/core-free-icons";

import { CheckInFlow } from "@/components/self-check-in/check-in-flow";
import { Card } from "@/components/ui/card";

// Public self check-in (cmr-be #798): opened from a front-desk-printed QR, on the patient's OWN
// phone, no login — not under app/(app), so it skips the auth layout entirely. Also added to
// proxy.ts's PUBLIC_PATHS (owner confirmed, 01-dic-2026) and app-shell.tsx's BARE_PREFIXES so no
// rail/header tries to resolve a session that will never exist here.
export default function CheckInPage() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense>
      <CheckInPageInner />
    </Suspense>
  );
}

function CheckInPageInner() {
  const t = useTranslations("selfCheckIn");
  const params = useSearchParams();
  const c = params.get("c");
  const tok = params.get("t");

  return (
    <div className="flex min-h-svh flex-col items-center gap-6 bg-muted px-4 py-10">
      <div className="flex items-center gap-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          <HugeiconsIcon icon={Stethoscope02Icon} className="size-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight">CMR</span>
      </div>
      <Card className="w-full max-w-sm px-6">
        <h1 className="mb-4 text-xl font-semibold tracking-tight">{t("title")}</h1>
        {c && tok ? (
          <CheckInFlow c={c} t={tok} />
        ) : (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-base text-destructive">
            {t("qrExpired")}
          </p>
        )}
      </Card>
    </div>
  );
}
