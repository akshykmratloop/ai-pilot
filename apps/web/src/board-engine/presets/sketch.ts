/**
 * The three presets RS draws: `hand_drawn_sketch`, `doodle` and `whiteboard`.
 *
 * They are the styles whose catalog `renderer` is `"sketch"` — all three of them — and without them
 * the 1.8a quality gate cannot be run at all, because its corpus is 30 topics × 2 languages × **5
 * presets** and slices 2 and 2b drew two.
 *
 * **The three geometry numbers are provisional, and saying so is the honest part.** rough's own
 * defaults are calibrated for canvases an order of magnitude larger than this 160-unit board (its
 * `maxRandomnessOffset` default of 2 units would displace every vertex by 1.25 % of the width), and
 * `bowing` is multiplied by that same offset, so the two are not independent. No screenshot of this
 * renderer existed when these were written. They are judged at `/board-lab` in a real browser and
 * the shipped values are recorded in `TASKS.md`; `presets/sketch.test.ts` holds the one thing a unit
 * test CAN judge, which is that they stay inside a sane fraction of the canvas.
 *
 * **No fill, in any of them.** §3.1 has no fill token, and R2 strokes and never fills because
 * declaration order only decides what is in front if what is in front is see-through. The catalog's
 * `direction` for `hand_drawn_sketch` does mention hatching, and that text is HTML-path copy which
 * `prompts/scene.ts:228-233` deliberately withholds from the scene producer for exactly this reason.
 * A hachure fill here would be a §3.1 amendment, not a renderer choice.
 */

import type { BoardPreset } from "./types";

/**
 * Style 1. Pencil weight, visible overdraw, open corners — field-notebook drawing.
 *
 * `draw` is the enter verb and it is a better fit here than anywhere else in the engine: RS emits a
 * `<path>` for every shape, which is exactly what `getTotalLength()` can measure at tick time, so a
 * sketch board reveals stroke by stroke with nothing degrading to a fade. (A `path` node is the one
 * exception, for the same reason `anim_2d`'s `pop` skips it: `geometryOf` gives it no centre, so
 * `renderVerbs.ts` has no enter to give it.)
 */
const HAND_DRAWN_SKETCH: BoardPreset = {
  id: "hand_drawn_sketch",
  strokeUnits: 0.6,
  labelFontUnits: 2.6,
  extras: { o: "--accent-4", p: "--accent-2", k: "--chalk-dim" },
  enterVerb: "draw",
  sketch: { roughness: 1.2, bowing: 1, maxOffsetUnits: 0.5 },
};

/** Style 2. Loose single-weight outlines with a deliberate wobble, for the youngest students. */
const DOODLE: BoardPreset = {
  id: "doodle",
  strokeUnits: 0.9,
  labelFontUnits: 2.75,
  extras: { o: "--accent-4", p: "--accent-3", k: "--accent-1" },
  // `pop` because this is the playful preset, and because it needs only a centre.
  enterVerb: "pop",
  sketch: { roughness: 2, bowing: 2, maxOffsetUnits: 0.8 },
};

/**
 * Style 8. Marker weight, drawn as if live — the tidiest of the three on purpose.
 *
 * Its roughness is the lowest any sketch preset should carry: a whiteboard marker wobbles, but a
 * diagram a teacher is building step by step has to stay readable while it is half-drawn.
 */
const WHITEBOARD: BoardPreset = {
  id: "whiteboard",
  strokeUnits: 0.7,
  labelFontUnits: 2.6,
  extras: { o: "--accent-1", p: "--accent-2", k: "--chalk-dim" },
  enterVerb: "draw",
  sketch: { roughness: 0.7, bowing: 0.5, maxOffsetUnits: 0.35 },
};

export const SKETCH_PRESETS: readonly BoardPreset[] = [HAND_DRAWN_SKETCH, DOODLE, WHITEBOARD];
