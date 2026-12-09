import type { useTranslations } from "next-intl";

import type { TrainFormReason } from "./train-form";

type Translator = ReturnType<typeof useTranslations>;

// Split out of therapy-booking-form.tsx (line-ceiling room): a pure mapping from why «Agendar» is
// blocked to its message, given the form's own translators (therapyBooking/appointmentsBooking.series/
// appointmentsBooking.typePicker/root) and its service-name lookup.
export function trainFormReasonText(
  r: TrainFormReason,
  t: Translator,
  tRoot: Translator,
  tSeries: Translator,
  tType: Translator,
  serviceName: (id: string) => string,
): string {
  switch (r.key) {
    case "loading":
      return tRoot("common.loading");
    case "noPermission":
      return tSeries("noPermission");
    case "catalogueFailed":
      return t("catalogueFailed");
    case "balanceHidden":
      return tType("noBookablePermission");
    case "balanceFailed":
      return tType("bookableFailed");
    case "checking":
      return tSeries("checking");
    case "overCap":
      return t("overCapDays", { therapy: serviceName(r.therapyId), used: r.used, n: r.left });
    case "dateSunday":
      return tSeries("dateSunday");
    case "checkFailed":
      return tSeries("checkFailed");
    case "fixRed":
      return tSeries("fixRed");
  }
}
