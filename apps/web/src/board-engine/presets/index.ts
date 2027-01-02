/**
 * Preset lookup, the fallback, and the record of which SVG styles nobody draws yet.
 *
 * No value import of `@aipilot/protocol` here — see `types.ts` for why. `coverage.test.ts` is the
 * node-environment test that reconciles this file with `STYLE_CATALOG`.
 */

import { ILLUSTRATION_PRESETS } from "./illustration";
import { SKETCH_PRESETS } from "./sketch";
import type { BoardPreset } from "./types";

/**
 * Every preset this renderer can draw: the two flat looks, then the three sketch looks.
 *
 * Flat first because `FALLBACK_PRESET` is the first entry and must stay `flat_vector` — a board that
 * fell back to a hand-drawn style would be substituting a different KIND of picture, not a different
 * shade of the same one.
 */
const ALL_PRESETS: readonly BoardPreset[] = [...ILLUSTRATION_PRESETS, ...SKETCH_PRESETS];

const BY_ID: ReadonlyMap<string, BoardPreset> = new Map(
  ALL_PRESETS.map((preset) => [preset.id, preset]),
);

/** Every preset this renderer can draw, in catalog order. */
export const DRAWN_PRESETS: readonly BoardPreset[] = ALL_PRESETS;

/**
 * The styles whose `renderer` is `"svg"` or `"sketch"` and which this slice does NOT draw, mapped to
 * the task that owns each — read from §5:617-619 of the approved plan, never inferred from `layout`.
 *
 * Every sketch-rendered style in the catalog is drawn as of slice 2c, so none appears here; a fourth
 * one arriving would fail `coverage.test.ts`'s completeness check rather than vanish from both maps,
 * which is how these three went unaccounted for until now.
 *
 * A map rather than a list because "not drawn yet" and "nobody is going to draw it" read identically
 * in a list, and the first draft of this file guessed three of these from their layout and put them
 * in the wrong task. The preset number beside each is the one §5 names it by, so the next reader can
 * check the claim in one lookup.
 */
export const NOT_YET_DRAWN: Readonly<Record<string, string>> = {
  motion_graphics: "1.8d (preset 9)",
  kinetic_typography: "1.8d (preset 10)",
  stop_motion: "1.8d (preset 11)",
  step_interactive: "1.8d (preset 26)",
  mixed_media: "1.8d (preset 30)",
  comic_strip: "1.8d (preset 4, panel layout)",
  infographic: "1.8c (preset 20)",
  animated_infographic: "1.8c (preset 33)",
  before_after: "1.8c (preset 24)",
  timeline: "1.8b-ii (preset 22, timeline layout)",
};

/**
 * The preset used when a document names one this renderer does not hold.
 *
 * `flat_vector` rather than a synthetic "default": it is a real style the catalog defines, so a
 * fallback board is a board drawn in a style the producer could also have asked for, not a
 * degraded one. The caller is told, so the substitution is visible.
 */
export const FALLBACK_PRESET: BoardPreset = ILLUSTRATION_PRESETS[0] as BoardPreset;

export interface PresetLookup {
  preset: BoardPreset;
  /** True when `id` was not found and `FALLBACK_PRESET` was substituted. */
  fellBack: boolean;
}

/** Never throws: an unknown id is a model error, and a board in the wrong style beats no board. */
export function presetFor(id: string): PresetLookup {
  const found = BY_ID.get(id);
  return found === undefined
    ? { preset: FALLBACK_PRESET, fellBack: true }
    : { preset: found, fellBack: false };
}

export type { BoardPreset, BoardVar, ExtraLetter, PaletteLetter } from "./types";
export { BOARD_VARS, PALETTE_LETTERS } from "./types";
