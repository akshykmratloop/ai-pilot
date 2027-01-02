/**
 * The two presets R2 draws in this slice: `flat_vector` and `anim_2d`.
 *
 * They are the only styles in `STYLE_CATALOG` whose `renderer` is `"svg"` AND whose `layout` is
 * `null` that §5 assigns to 1.8a — the other five layout-free SVG styles belong to 1.8d and the five
 * with a layout to 1.8b-ii/1.8c. `coverage.test.ts` asserts both of those facts rather than trusting
 * this comment.
 *
 * They differ only in weight, and that is honest rather than thin: both are flat vector looks over
 * the same palette, and §4 gives them the same `layout` and the same `zoom`. The difference has to
 * be real for a reason beyond taste, though — `render.test.ts` proves a look-level restyle by
 * swapping one for the other and asserting no element attribute changed, which needs at least one
 * root variable to actually move.
 */

import type { BoardPreset } from "./types";

/**
 * Style 3. The reference flat look: thin even strokes, labels at the R4 floor's comfortable side.
 *
 * `labelFontUnits` 2.5 is 20 px at the 1280 px frame R4 measures at (160 units wide, so 8 px per
 * unit) — above the 14 px floor and above the 16 px Devanagari floor, so a Hindi label is legible
 * without the renderer having to raise it and report a repair on every single scene.
 */
const FLAT_VECTOR: BoardPreset = {
  id: "flat_vector",
  strokeUnits: 0.5,
  labelFontUnits: 2.5,
  extras: { o: "--accent-4", p: "--accent-2", k: "--chalk-dim" },
  // `fade` rather than `draw`: a flat look has fills as well as strokes, and `draw` degrades to
  // `fade` for anything it cannot measure a stroke length on, so half a board would arrive one way
  // and half the other. One arrival for every shape is the calmer picture and the honest one.
  enterVerb: "fade",
  // The reference FLAT look: no sketching at all, which is what `coverage.test.ts` reconciles
  // against the catalog's `renderer: "svg"`.
  sketch: null,
};

/**
 * Style 6. The same geometry drawn for motion: heavier strokes so a moving shape stays readable,
 * and slightly larger labels for the same reason.
 */
const ANIM_2D: BoardPreset = {
  id: "anim_2d",
  strokeUnits: 0.8,
  labelFontUnits: 2.75,
  extras: { o: "--accent-4", p: "--accent-3", k: "--chalk-dim" },
  // `pop` is the motion-graphics arrival, and this is the preset for motion. It needs a rotation
  // origin, so a node with no declared geometry (a `path`) simply gets no enter here — silently,
  // because an engine-chosen default has no scene line to report against.
  enterVerb: "pop",
  sketch: null,
};

export const ILLUSTRATION_PRESETS: readonly BoardPreset[] = [FLAT_VECTOR, ANIM_2D];
