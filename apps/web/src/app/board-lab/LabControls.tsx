"use client";

import type { LangCode, Level, StyleId } from "@aipilot/protocol";
import type { LabSelection } from "./BoardLab";
import { LAB_FIXTURES } from "./fixtures";

/**
 * The lab's controls, split out so `BoardLab` stays a mount and this stays a form.
 *
 * Native `<select>` and `<button>` throughout: this route is read by a developer and by Playwright,
 * and the project's own styled controls would put Phase-4 chrome in front of the one thing the page
 * exists to show. Every control is labelled, because axe runs over every route in CI.
 */

export interface LabControlsProps {
  selection: LabSelection;
  presets: readonly StyleId[];
  langs: readonly LangCode[];
  levels: readonly Level[];
  paused: boolean;
  onSelect: (next: LabSelection) => void;
  onTogglePause: () => void;
}

const FIELD_CLASS = "rounded border border-border bg-surface px-2 py-1 text-sm";

export function LabControls({
  selection,
  presets,
  langs,
  levels,
  paused,
  onSelect,
  onTogglePause,
}: LabControlsProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-xs text-text-dim">
        Scene
        <select
          className={FIELD_CLASS}
          value={selection.fixtureId}
          onChange={(event) => {
            /* Switching scene also adopts the preset and language §3.1 wrote it in, so the first
               view of a fixture is the one the grammar describes rather than the last selection's. */
            const next = LAB_FIXTURES.find((entry) => entry.id === event.target.value);
            if (!next) return;
            onSelect({ ...selection, fixtureId: next.id, preset: next.preset, lang: next.lang });
          }}
        >
          {LAB_FIXTURES.map((fixture) => (
            <option key={fixture.id} value={fixture.id}>
              {fixture.title}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-text-dim">
        Preset
        <select
          className={FIELD_CLASS}
          value={selection.preset}
          onChange={(event) => onSelect({ ...selection, preset: event.target.value as StyleId })}
        >
          {/* Only the presets this renderer draws. A style the engine has no preset for falls back
              to `flat_vector` inside the frame, which would read here as "the control did nothing". */}
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-text-dim">
        Language
        <select
          className={FIELD_CLASS}
          value={selection.lang}
          onChange={(event) => onSelect({ ...selection, lang: event.target.value as LangCode })}
        >
          {langs.map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-text-dim">
        Level
        <select
          className={FIELD_CLASS}
          value={selection.level}
          onChange={(event) => onSelect({ ...selection, level: event.target.value as Level })}
        >
          {/* Level only reaches the frame as `fontFloorPx`, which is R4's whole input. */}
          {levels.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className={`${FIELD_CLASS} font-medium`}
        aria-pressed={paused}
        onClick={onTogglePause}
      >
        {paused ? "Resume" : "Pause"}
      </button>
    </div>
  );
}
