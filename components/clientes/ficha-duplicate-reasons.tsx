"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import { listDuplicateReasons } from "@/lib/api/patient-duplicates";
import { familyRow } from "@/lib/patients/family";
import { useResource } from "@/hooks/use-resource";
import { ErrorState, Panel } from "@/components/kit/panel";

// «Comparte teléfono» on the patient record: the reasons written when a patient was saved although
// another patient has the same phone (cmr-be `patient_duplicate_reasons`; the save form tells staff the
// reason is kept with their name on both records). Shown only when there is one: most patients have none.
// Read over every center the person can read, like the record (a readable other patient shows by name).
export function FichaDuplicateReasons({ patientId }: { patientId: string }) {
  const t = useTranslations("patients.duplicateReasons");
  const format = useFormatter();
  const res = useResource(
    () => listDuplicateReasons(patientId),
    [patientId],
  );
  if (res.state.kind === "loading") return null;
  if (res.state.kind === "fail")
    return (
      <Panel title={t("title")}>
        <div className="px-5 py-4">
          <ErrorState message={t("loadFailed")} />
        </div>
      </Panel>
    );
  const rows = res.state.data;
  if (!rows.length) return null;
  return (
    <Panel title={t("title")}>
      <ul className="divide-y divide-border/70">
        {rows.map((r) => {
          const other = familyRow(r);
          const who = other.href ? (
            <Link href={other.href} className="underline-offset-4 hover:underline">
              {other.name ?? t("noName")}
            </Link>
          ) : (
            <span className="text-muted-foreground">{t("otherCenter")}</span>
          );
          return (
            <li key={r.id} className="space-y-1 px-5 py-3 text-sm">
              <p>
                {t("sharesPhone")} {who}
              </p>
              <p className="text-foreground">«{r.reason}»</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {t(r.savedPatient ? "writtenSaving" : "writtenSavingOther", {
                  who: r.createdByName ?? t("unknownWriter"),
                  when: format.dateTime(new Date(r.createdAt), "dateAndTime"),
                })}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
