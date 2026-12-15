import { consultSubtypeLabel } from "@/components/patient-desk/service-filter-dropdown"
import type { useTranslations } from "next-intl"

// Consultation patients in the room, by subtype, with the sum (owner, 06-nov-2026: "no obligar al
// usuario a sumarlas de cabeza") — pulled out of patient-desk.tsx (which was about to cross the
// 600-line ceiling) rather than split for its own sake.
export function EnSalaSummary({
  consultSubtypes,
  consultSubtypeCounts,
  t,
  tRoot,
}: {
  consultSubtypes: Parameters<typeof consultSubtypeLabel>[0][]
  consultSubtypeCounts: Map<string, number>
  t: ReturnType<typeof useTranslations>
  tRoot: ReturnType<typeof useTranslations>
}) {
  if (consultSubtypes.length === 0) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3">
      <span>{t("enSala")}:</span>
      {consultSubtypes.map((s) => (
        <span key={s.slug} className="whitespace-nowrap">
          {consultSubtypeLabel(s, t, tRoot)}{" "}
          <span className="font-semibold text-foreground tabular-nums">{consultSubtypeCounts.get(s.slug) ?? 0}</span>
        </span>
      ))}
      <span className="whitespace-nowrap">
        {t("enSalaTotal")}{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {[...consultSubtypeCounts.values()].reduce((sum, n) => sum + n, 0)}
        </span>
      </span>
    </span>
  )
}
