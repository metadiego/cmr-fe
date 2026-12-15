"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { ProductoPicker } from "@/components/inventario/producto-picker";
import { DatePicker } from "@/components/ui/date-picker";
import { Switch } from "@/components/ui/switch";

export type PickedProduct = { id: string; name: string };
export type ServiceBalanceFilterState = { products: PickedProduct[]; from: string; to: string; onlyPending: boolean };

// The report's filters, always on screen with their labels (CLAUDE.md rule 10): services (several, empty =
// all), purchase date range (optional), «Solo con pendiente». The clinics come from the top bar.
export function ServiceBalanceFilters({
  value,
  onChange,
}: {
  value: ServiceBalanceFilterState;
  onChange: (v: ServiceBalanceFilterState) => void;
}) {
  const t = useTranslations("serviceBalance");
  // The picker is a one-shot adder: it clears after each pick so the next service can be searched.
  const [pickerKey, setPickerKey] = React.useState(0);
  const set = (patch: Partial<ServiceBalanceFilterState>) => onChange({ ...value, ...patch });

  return (
    <div className="no-print flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="flex min-w-[260px] flex-1 flex-col gap-1.5">
        <label htmlFor="sb-services" className="text-xs font-medium text-muted-foreground">{t("filters.services")}</label>
        <ProductoPicker
          key={pickerKey}
          id="sb-services"
          value=""
          soloFisicos={false}
          placeholder={value.products.length ? t("filters.addService") : t("filters.allServices")}
          onChange={(id, p) => {
            if (id && !value.products.some((x) => x.id === id)) set({ products: [...value.products, { id, name: p?.name ?? id }] });
            setPickerKey((k) => k + 1);
          }}
        />
        {value.products.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {value.products.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-xs shadow-xs">
                {p.name}
                <button
                  type="button"
                  aria-label={t("filters.removeService", { name: p.name })}
                  title={t("filters.removeService", { name: p.name })}
                  onClick={() => set({ products: value.products.filter((x) => x.id !== p.id) })}
                  className="text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="sb-from" className="text-xs font-medium text-muted-foreground">{t("filters.from")}</label>
        <DatePicker id="sb-from" value={value.from} onChange={(from) => set({ from })} max={value.to || undefined} clearable className="h-9 w-[170px]" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="sb-to" className="text-xs font-medium text-muted-foreground">{t("filters.to")}</label>
        <DatePicker id="sb-to" value={value.to} onChange={(to) => set({ to })} min={value.from || undefined} clearable className="h-9 w-[170px]" />
      </div>
      <label className="flex h-9 items-center gap-2 text-sm">
        <Switch checked={value.onlyPending} onCheckedChange={(onlyPending) => set({ onlyPending })} />
        {t("filters.onlyPending")}
      </label>
    </div>
  );
}
