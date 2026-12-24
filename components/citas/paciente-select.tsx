"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { useTranslations } from "next-intl";

import { listPacientes, type Paciente } from "@/lib/api/pacientes";
import { mixesCenters, withoutPatient } from "@/lib/patients/family";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

// A dialog blocks the wheel and touch scroll of anything outside it, and the list is portalled out of it:
// keep those events from reaching the dialog's lock so the list scrolls.
function letItScroll(el: HTMLDivElement | null) {
  if (!el) return;
  const stop = (e: Event) => e.stopPropagation();
  el.addEventListener("wheel", stop, { passive: true });
  el.addEventListener("touchmove", stop, { passive: true });
  return () => {
    el.removeEventListener("wheel", stop);
    el.removeEventListener("touchmove", stop);
  };
}

// Async patient picker: type to search (server-side `q`), click a result to
// select. Once selected, shows the patient with a "change" affordance.
// `centerIds`: narrow the search to those centers; omitted = every center the person can read (the BE's
// read scope). When the results come from more than one center, each row says its center.
// `excludeId`: a patient that must not be offered (e.g. the record being edited).
export function PacienteSelect({
  id,
  value,
  onChange,
  centerIds,
  excludeId,
}: {
  id?: string;
  value: Paciente | null;
  onChange: (p: Paciente | null) => void;
  centerIds?: string[];
  excludeId?: string;
}) {
  const t = useTranslations("appointments");
  const tp = useTranslations("patients");
  const [query, setQuery] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Debounce the query that drives the search request.
  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(id);
  }, [query]);

  const { state } = useResource(
    () =>
      debounced.length >= 1
        ? listPacientes({ q: debounced, limit: 8, ...(centerIds?.length ? { centerIds } : {}) })
        : Promise.resolve({ items: [], pagination: { total: 0, page: 1, limit: 8 } }),
    [debounced, centerIds?.join(",") ?? ""],
  );

  if (value) {
    return (
      // Same h-9 box as the inputs/selects around it, so form rows line up.
      <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-input bg-input/30 pr-1 pl-3">
        <span className="truncate text-sm font-medium">
          {(value.displayName || [value.firstName, value.lastName].filter(Boolean).join(" "))}
          {value.medicalRecordNumber && (
            <span className="ml-2 font-mono text-xs text-muted-foreground">
              {t("record", { record: value.medicalRecordNumber })}
            </span>
          )}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7"
          onClick={() => {
            onChange(null);
            setQuery("");
            setOpen(false);
          }}
        >
          {t("changePatient")}
        </Button>
      </div>
    );
  }

  return (
    // In a popover (portal), not an absolute box: inside a dialog the scrolling body cut the list off at
    // the footer (owner, 24-dic-2026). It opens upwards when there is no room below.
    <Popover open={open && debounced.length >= 1} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          ref={inputRef}
          id={id}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={t("searchPatient")}
          autoComplete="off"
        />
      </PopoverAnchor>
      <PopoverContent
        ref={letItScroll}
        align="start"
        className="max-h-[min(17rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) gap-0 overflow-y-auto rounded-md p-1"
        // The person keeps typing: focus never leaves the field, and clicking it does not close the list.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (inputRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
          {state.kind === "loading" && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">{t("searching")}</p>
          )}
          {state.kind === "ok" && withoutPatient(state.data.items, excludeId).length === 0 && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">{t("noPatients")}</p>
          )}
          {state.kind === "ok" &&
            withoutPatient(state.data.items, excludeId).map((p, _i, rows) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onChange(p);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
              >
                <span className="min-w-0 truncate">
                  {(p.displayName || [p.firstName, p.lastName].filter(Boolean).join(" "))}
                  {mixesCenters(rows) && p.clinicName && (
                    <span className="text-muted-foreground"> · {p.clinicName}</span>
                  )}
                  {p.deceased && <span className="ml-1.5 text-xs font-medium text-destructive">{tp("deceased")}</span>}
                  {p.visitor && !mixesCenters(rows) && (
                    <Badge variant="outline" className="ml-1.5">{tp("visitor.tag", { clinicName: p.clinicName || "—" })}</Badge>
                  )}
                </span>
                {p.medicalRecordNumber && (
                  <span className="font-mono text-xs text-muted-foreground">
                    {p.medicalRecordNumber}
                  </span>
                )}
              </button>
            ))}
      </PopoverContent>
    </Popover>
  );
}
