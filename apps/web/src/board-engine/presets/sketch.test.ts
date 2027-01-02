// @vitest-environment node
import { fontFloorPx } from "@/visual-runtime/audit";
import { describe, expect, it } from "vitest";
import { BOUNDS } from "../sceneGraph";
import { SKETCH_PRESETS } from "./sketch";
import type { BoardPreset, RoughStyle } from "./types";

/**
 * What a unit test can honestly judge about three numbers chosen by eye.
 *
 * It cannot judge whether `hand_drawn_sketch` looks hand-drawn — that is a screenshot at
 * `/board-lab` and a line in `TASKS.md`, and `sketch.ts` says so in its own docblock. What it CAN
 * judge is the class of mistake that makes a board unreadable rather than ugly, and every case here
 * is one of those: a displacement measured against the wrong canvas, a weight that vanishes, a label
 * under R4's floor, or three presets that are secretly the same preset.
 *
 * `renderers/rough.test.ts` drives the renderer with a LOCAL style literal on purpose, so these
 * numbers can be retuned in a browser without a renderer test silently changing meaning. This file
 * is the only place they are pinned.
 */

/** §3.7's reference frame: R4 measures at 1280 px across a 160-unit canvas, so 8 px per unit. */
const PX_PER_UNIT = 1280 / BOUNDS.canvasWidth;

/**
 * The ceiling that exists to catch one specific mistake: rough's own `maxRandomnessOffset` default.
 *
 * It is **2 user units**, calibrated for the few-hundred-pixel canvases every published example uses.
 * Two units here is 1.25 % of the board's width, displacing the corner of a 6-unit circle by a third
 * of its radius — so the default leaking in through a copied snippet is a geometry bug, not a look.
 * One per cent of the width is the band these three were tuned inside, which the default fails by 25×.
 */
const MAX_OFFSET_CEILING = BOUNDS.canvasWidth / 100;

/** Throws rather than casts: a sketch preset with no `RoughStyle` is a bug in the table, not input. */
function styleOf(preset: BoardPreset): RoughStyle {
  const { sketch } = preset;
  if (sketch === null) throw new Error(`${preset.id} is a sketch preset carrying no RoughStyle`);
  return sketch;
}

function presetNamed(id: string): BoardPreset {
  const found = SKETCH_PRESETS.find((preset) => preset.id === id);
  if (found === undefined) throw new Error(`${id} is missing from SKETCH_PRESETS`);
  return found;
}

describe("every sketch preset", () => {
  it("carries a RoughStyle, which is the field that makes it one", () => {
    expect(SKETCH_PRESETS.length).toBeGreaterThan(0);
    for (const preset of SKETCH_PRESETS) expect(styleOf(preset)).toBeDefined();
  });

  it("keeps rough's displacement inside one per cent of the canvas", () => {
    for (const preset of SKETCH_PRESETS) {
      const { maxOffsetUnits } = styleOf(preset);
      expect(maxOffsetUnits, preset.id).toBeGreaterThan(0);
      expect(maxOffsetUnits, preset.id).toBeLessThanOrEqual(MAX_OFFSET_CEILING);
    }
  });

  /**
   * `roughness` 0 is a straight line — a sketch preset that sketches nothing — and rough's own
   * documentation calls values above 3 unusable. `bowing` 0 means no line bends in the middle, which
   * is legitimate for a tidy preset, so only its upper bound is checked.
   */
  it("keeps roughness and bowing inside rough's usable band", () => {
    for (const preset of SKETCH_PRESETS) {
      const { roughness, bowing } = styleOf(preset);
      expect(roughness, preset.id).toBeGreaterThan(0);
      expect(roughness, preset.id).toBeLessThanOrEqual(3);
      expect(bowing, preset.id).toBeGreaterThanOrEqual(0);
      expect(bowing, preset.id).toBeLessThanOrEqual(3);
    }
  });

  /**
   * R4's floor in scene units, so the renderer never has to raise a label it was given.
   *
   * `labelFontUnits` is the size every sizeless label takes, and `box`, `circ`, `ell` and `arr` have
   * no size slot at all — so most board text arrives at this number. Below the floor `render.ts`
   * clamps it up, which is correct and also means the preset's chosen size was fiction on every
   * scene. Measured against the stricter Hindi floor, because C2 puts Devanagari on the same board.
   */
  it("sizes its labels above R4's floor rather than relying on the clamp", () => {
    const floorUnits = fontFloorPx("primary", "hi") / PX_PER_UNIT;
    for (const preset of SKETCH_PRESETS) {
      expect(preset.labelFontUnits, preset.id).toBeGreaterThanOrEqual(floorUnits);
    }
  });

  /** A weight near zero is an invisible board; past ~1.5 units a 6-unit shape is mostly stroke. */
  it("strokes at a weight that is visible without swallowing a small shape", () => {
    for (const preset of SKETCH_PRESETS) {
      expect(preset.strokeUnits, preset.id).toBeGreaterThan(0.25);
      expect(preset.strokeUnits, preset.id).toBeLessThanOrEqual(1.5);
    }
  });
});

describe("the three looks as a set", () => {
  /**
   * D5, and the assumption `render.test.ts`'s sketch-to-sketch case rests on.
   *
   * `restyle()` answers `"rerender"` for sketch → sketch because the two presets produce different
   * PATH DATA. If two of them carried identical `RoughStyle` values that answer would be a needless
   * re-render of an unchanged picture — and the three presets would be one preset wearing three
   * names, which is precisely what E1 and the contact sheet exist to prevent.
   */
  it("gives each preset geometry of its own, not only a different weight", () => {
    const keys = SKETCH_PRESETS.map((preset) => {
      const { roughness, bowing, maxOffsetUnits } = styleOf(preset);
      return `${roughness}/${bowing}/${maxOffsetUnits}`;
    });
    expect(new Set(keys).size).toBe(SKETCH_PRESETS.length);
  });

  /**
   * `sketch.ts` claims `whiteboard` is "the tidiest of the three on purpose", because a diagram a
   * teacher builds step by step has to stay readable while it is half-drawn. A claim in a docblock
   * that nothing checks is a claim that quietly stops being true the next time these are tuned.
   */
  it("keeps whiteboard the tidiest, as its own docblock claims", () => {
    const tidiest = styleOf(presetNamed("whiteboard"));
    for (const preset of SKETCH_PRESETS) {
      expect(styleOf(preset).roughness, preset.id).toBeGreaterThanOrEqual(tidiest.roughness);
    }
  });
});
