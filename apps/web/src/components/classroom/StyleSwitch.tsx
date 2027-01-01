"use client";

import { STYLE_CATALOG, type BoardItem, type StyleChoice, type StyleId } from "@aipilot/protocol";
import { useState } from "react";
import { StyleFanSheet } from "@/components/style";
import { useLang, useStrings } from "@/lib/i18n";

export interface StyleSwitchProps {
  /**
   * The picture ON SCREEN, not the current step's.
   *
   * `controls.stageItem`, because the stage resolves as `answer?.visual ?? visuals[currentStep]`
   * (`useLessonControls.ts:56`): while an answer is on stage, the step's index holds a picture
   * nobody can see, and restyling that one would change something off screen while the visible
   * board sat still. The item is also the only place a restyled look is recorded — the stored
   * step still carries the planner's original pick — so reading the step would make this control
   * state the wrong style.
   */
  item: BoardItem | null;
  onChange: (style: StyleId) => void;
  /** True while a restyle is streaming, so a second click cannot race the first. */
  busy: boolean;
}

/**
 * The style of the picture on the board, and a way to change it mid-class (E4).
 *
 * Shaped like `LanguageSwitch` beside it, and for the same reason: this is not a setting, it
 * spends a model call and redraws what the student is looking at. It opens the launcher's fan
 * rather than carrying a second list of its own, so all 35 stay in one place.
 *
 * Disabled whenever there is no ready picture to restyle — a slot still drawing has nothing to
 * change and a second generation would race the first; a failed slot has no style to show, and
 * what that state offers is the repair path, not this one.
 */
export function StyleSwitch({ item, onChange, busy }: StyleSwitchProps) {
  const copy = useStrings().classroom;
  const lang = useLang();
  const [open, setOpen] = useState(false);

  const style = item?.style ?? null;
  const label = style ? STYLE_CATALOG[style].label[lang] : "—";

  function pick(choice: StyleChoice) {
    setOpen(false);
    // The fan offers "auto" because the launcher needs it, but a lesson-level "let Aria choose"
    // is not a thing a single picture can be. Picking it here changes nothing.
    if (choice !== "auto" && choice !== style) onChange(choice);
  }

  return (
    <>
      <button
        type="button"
        aria-label={copy.styleSwitchLabel}
        disabled={busy || item === null}
        onClick={() => setOpen(true)}
        className="flex min-h-8 items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-text-dim transition-colors hover:bg-surface-2 hover:text-text disabled:cursor-default disabled:opacity-50"
      >
        {busy ? copy.styleSwitchBusy : label}
      </button>
      <StyleFanSheet
        open={open}
        value={style ?? "auto"}
        group={style ? STYLE_CATALOG[style].group : null}
        onPick={pick}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
