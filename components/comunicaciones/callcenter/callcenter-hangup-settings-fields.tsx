import { useTranslations } from "next-intl";

import { Field } from "@/components/kit/field";
import { Input } from "@/components/ui/input";

/** "Colgó enseguida" / "Llama y cuelga" settings (cmr-be PR #995) — split out of the call center
 *  settings page purely to keep that file under the repo's 600-line ceiling. */
export function CallcenterHangupSettingsFields({
  quickHangupSeconds,
  onQuickHangupSeconds,
  invalidQuickHangupSeconds,
  repeatHangupMin,
  onRepeatHangupMin,
  invalidRepeatHangupMin,
}: {
  quickHangupSeconds: string;
  onQuickHangupSeconds: (v: string) => void;
  invalidQuickHangupSeconds: boolean;
  repeatHangupMin: string;
  onRepeatHangupMin: (v: string) => void;
  invalidRepeatHangupMin: boolean;
}) {
  const t = useTranslations("callcenterConfig");
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t("quickHangupSeconds")} htmlFor="cc-quick-hangup" hint={t("quickHangupSecondsHint")}>
        <Input
          id="cc-quick-hangup"
          type="number"
          min={0}
          max={60}
          value={quickHangupSeconds}
          aria-invalid={invalidQuickHangupSeconds}
          onChange={(e) => onQuickHangupSeconds(e.target.value)}
        />
      </Field>
      <Field label={t("repeatHangupMin")} htmlFor="cc-repeat-hangup" hint={t("repeatHangupMinHint")}>
        <Input
          id="cc-repeat-hangup"
          type="number"
          min={2}
          max={20}
          value={repeatHangupMin}
          aria-invalid={invalidRepeatHangupMin}
          onChange={(e) => onRepeatHangupMin(e.target.value)}
        />
      </Field>
    </div>
  );
}
