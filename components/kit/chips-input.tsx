"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

// Free-text chips (an email, a phone, a raw WhatsApp chat id — anything the kit's pickers don't
// cover): type a value, Enter or comma adds it, the badge's × removes it. One definition instead of
// three near-identical inline builds (allowedSenders / managerRecipients / whatsappChatIds in
// cmr-be #962, handoff-inventory-count-reports.md).
export function ChipsInput({
  id,
  values,
  onChange,
  placeholder,
  disabled,
  className,
}: {
  id?: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = React.useState("");

  function commit() {
    const v = draft.trim();
    setDraft("");
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => (
          <Badge key={v} variant="outline" className="gap-1 py-1">
            {v}
            {!disabled && (
              <button
                type="button"
                aria-label={`remove-${v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="rounded-full p-0.5 hover:bg-muted"
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
              </button>
            )}
          </Badge>
        ))}
      </div>
      {!disabled && (
        <Input
          id={id}
          value={draft}
          onChange={(e) => {
            if (e.target.value.endsWith(",")) {
              setDraft(e.target.value.slice(0, -1));
              commit();
              return;
            }
            setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          onBlur={commit}
          placeholder={placeholder}
          className="mt-1.5 h-9"
        />
      )}
    </div>
  );
}
