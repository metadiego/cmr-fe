"use client"

import * as React from "react"
import { useTranslations } from "next-intl"

import { Button } from "@/components/ui/button"

/**
 * Error boundary for ONE region of a screen (owner, 22-dic-2026: «eso no puede volver a suceder»).
 * A queue entry with `patient: null` threw inside the patient desk's therapy strip and the route
 * boundary replaced the whole desk with «Algo salió mal». Wrapped regions fail alone: a short notice
 * with «Reintentar» where the region was, and the rest of the screen keeps working.
 */
export class SectionBoundary extends React.Component<
  { children: React.ReactNode; compact?: boolean },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error("[SectionBoundary]", error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <SectionFailed compact={this.props.compact} onRetry={() => this.setState({ failed: false })} />
  }
}

function SectionFailed({ compact, onRetry }: { compact?: boolean; onRetry: () => void }) {
  const t = useTranslations("common")
  return (
    <div
      role="alert"
      className={
        "flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 text-sm text-destructive " +
        (compact ? "px-3 py-1.5" : "px-4 py-3")
      }
    >
      <span>{t("sectionError")}</span>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  )
}
