"use client";

import { STYLE_GROUPS, STYLE_CATALOG, type StyleChoice, type StyleGroup } from "@aipilot/protocol";
import { useState } from "react";
import { Chip } from "@/components/ui";
import { useLang, useStrings } from "@/lib/i18n";
import { StyleFanSheet } from "./StyleFanSheet";

export interface StylePickerProps {
  value: StyleChoice;
  onChange: (value: StyleChoice) => void;
  /** Disabled while a class is starting, so a late click cannot change a request in flight. */
  disabled?: boolean;
}

/**
 * Seven group "sticks" that open the fan of all 35 styles (E1).
 *
 * Seven chips rather than thirty-five: the owner's own grouping is the only thing that makes
 * this choice readable at a glance, and a grid of 35 on the launcher would bury the topic field
 * that actually starts the class.
 */
export function StylePicker({ value, onChange, disabled = false }: StylePickerProps) {
  const copy = useStrings().launcher;
  const lang = useLang();
  const [openGroup, setOpenGroup] = useState<StyleGroup | null>(null);
  const [open, setOpen] = useState(false);

  const chosen = value === "auto" ? copy.styleAuto : (STYLE_CATALOG[value]?.label[lang] ?? value);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{copy.styleLabel}</span>
      <div className="flex flex-wrap gap-2">
        <Chip
          selected={value === "auto"}
          disabled={disabled}
          onClick={() => onChange("auto")}
          aria-label={copy.styleAuto}
        >
          {copy.styleAuto}
        </Chip>
        {STYLE_GROUPS.map((group) => (
          <Chip
            key={group}
            disabled={disabled}
            aria-label={copy.styleGroupLabel(copy.styleGroups[group] ?? group)}
            onClick={() => {
              setOpenGroup(group);
              setOpen(true);
            }}
          >
            {copy.styleGroups[group] ?? group}
          </Chip>
        ))}
      </div>
      {/* The current choice in words, so it is not carried by the chip's colour alone. */}
      <p className="text-xs text-text-muted">{copy.styleChosen(chosen)}</p>
      <StyleFanSheet
        open={open}
        value={value}
        group={openGroup}
        onPick={(picked) => {
          onChange(picked);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
