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
  const strong = (n: number) => <span className="font-semibold text-foreground tabular-nums">{n}</span>
  return (
    <span>
      {t("enSala")} {strong([...consultSubtypeCounts.values()].reduce((sum, n) => sum + n, 0))} (
      {consultSubtypes.map((s, i) => (
        <span key={s.slug} className="whitespace-nowrap">
          {i > 0 && " · "}
          {consultSubtypeLabel(s, t, tRoot)} {strong(consultSubtypeCounts.get(s.slug) ?? 0)}
        </span>
      ))}
      )
    </span>
  )
}
