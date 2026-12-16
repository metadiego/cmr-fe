import * as React from "react";
import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { Building06Icon } from "@hugeicons/core-free-icons";

import { Field } from "@/components/kit/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Layout genérico (sin lógica del dominio) del formulario de paciente — extraído de
// paciente-form-sheet.tsx para hacerle lugar a campos nuevos sin subir su ceiling de DEBT.
export function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: Parameters<typeof HugeiconsIcon>[0]["icon"];
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        {icon ? <HugeiconsIcon icon={icon} strokeWidth={2} className="size-3.5" /> : null}
        {title}
      </h3>
      {children}
    </section>
  );
}

export function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>;
}

/** The center a new patient is created in, for people who work in more than one. */
export function CenterPickerSection({
  centers,
  value,
  onChange,
}: {
  centers: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("patients.form");
  return (
    <Section title={t("sectionCentro")} icon={Building06Icon}>
      <Field label={t("centro")} required>
        <Select value={value || undefined} onValueChange={onChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={t("centroPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {centers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </Section>
  );
}
