"use client";

import { useTranslations } from "next-intl";

import { listSwitchboards } from "@/lib/api/callcenter-switchboards";
import { useResource } from "@/hooks/use-resource";
import { Field } from "@/components/kit/field";
import { ChipsInput } from "@/components/kit/chips-input";

/** "Extensiones de cola" (cmr-be PR #996) — split out of the call center settings page purely to keep
 *  that file under the repo's 600-line ceiling, same reason as CallcenterHangupSettingsFields.
 *  One row per switchboard (pbx): the live switchboard list seeds the rows, so a pbx with no
 *  extensions configured yet still shows up to configure; a stale pbx already in `value` (e.g. a
 *  retired switchboard) stays visible too rather than silently dropping its data on save. */
export function CallcenterQueueExtensionsFields({
  value,
  onChange,
}: {
  value: Record<string, string[]>;
  onChange: (next: Record<string, string[]>) => void;
}) {
  const t = useTranslations("callcenterConfig");
  const { state } = useResource(() => listSwitchboards(), []);
  const boards = state.kind === "ok" ? state.data : [];
  const pbxList = Array.from(new Set([...boards.map((b) => b.pbx), ...Object.keys(value)])).sort();

  if (pbxList.length === 0) return null;

  return (
    <Field label={t("queueExtensions")} hint={t("queueExtensionsHint")}>
      <div className="space-y-3">
        {pbxList.map((pbx) => (
          <div key={pbx} className="flex items-start gap-3">
            <span className="w-32 shrink-0 pt-2 font-mono text-sm text-muted-foreground">{pbx}</span>
            <ChipsInput
              id={`cc-queue-ext-${pbx}`}
              values={value[pbx] ?? []}
              onChange={(next) => onChange({ ...value, [pbx]: next })}
              placeholder={t("queueExtensionsPlaceholder")}
              className="flex-1"
            />
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("queueExtensionsRecalcNote")}</p>
    </Field>
  );
}
