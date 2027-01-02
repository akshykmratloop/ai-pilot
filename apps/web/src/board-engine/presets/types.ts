/**
 * What a preset changes about the drawing, as data the renderer reads.
 *
 * The board keeps its own table rather than extending `StyleRecord`, because `importHygiene.test.ts`
 * forbids a value import of `@aipilot/protocol` from this directory: that barrel imports Zod on its
 * first line and the whole eager board bundle is 120 KB gzip (§3.11). So this duplicates the ID SET,
 * never the records, and `coverage.test.ts` is what keeps the two in agreement.
 *
 * `enterVerb` arrived in slice 2b, with the tween core that reads it. Deliberately still NOT here:
 * a boil rate and a per-preset font stack, both of which §3.1 lists as things a preset selects.
 * Nothing consumes either — rough.js is slice 2c, and every element is emitted with
 * `font-family="var(--board-font)"` so one stack serves every preset. Part 4's C5 amendment says
 * carrying an unused field and calling it extensibility is not acceptable, and says it about exactly
 * this shape, so they arrive beside their consumers too.
 */

/**
 * The ten letters `tokens.ts` accepts as a colour (§3.1's colour model).
 *
 * Six map to a board variable for every preset; `o`, `p` and `k` are what §3.1 calls "preset
 * extras" and are per-preset; `m` is the mood accent.
 */
export const PALETTE_LETTERS = ["w", "d", "y", "b", "g", "r", "o", "p", "k", "m"] as const;
export type PaletteLetter = (typeof PALETTE_LETTERS)[number];

/** The three letters a preset gets to choose for itself. */
export type ExtraLetter = "o" | "p" | "k";

/**
 * Every board colour `design/tokens.ts` defines, by name.
 *
 * Spelled out rather than imported, for the Zod reason above. `coverage.test.ts` imports
 * `BOARD_TOKENS` — it runs in node, not in the frame — and asserts this list still matches it, so a
 * rename in the design system fails a test here instead of painting an element with an empty value.
 */
export const BOARD_VARS = [
  "--board-bg",
  "--board-frame",
  "--chalk",
  "--chalk-dim",
  "--accent-1",
  "--accent-2",
  "--accent-3",
  "--accent-4",
] as const;
export type BoardVar = (typeof BOARD_VARS)[number];

/**
 * What rough.js is told, for the presets that draw by hand. Three fields, each consumed.
 *
 * `maxOffsetUnits` exists because the library's `maxRandomnessOffset` defaults to **2 user units**
 * and every published example is a canvas a few hundred pixels wide. This one is 160 units across
 * (§3.1), so the default displaces every vertex by 1.25 % of the board — on shapes whose radius is
 * often 6 units. It is not independent of `bowing` either: rough's own formula is
 * `bowing * maxRandomnessOffset * (y2 - y1) / 200`, so the two are tuned together per preset and
 * judged in a browser, which is the only honest way to pick them.
 *
 * Deliberately absent: `fillStyle`. R2 strokes and never fills, because §3.1 makes declaration order
 * decide what is in front and that only means something if what is in front is see-through — and the
 * grammar has no fill token at all. No fill also means rough returns exactly one op set per shape,
 * which is what keeps one node one `<path>`.
 */
export interface RoughStyle {
  /** rough's `roughness`: how far the strokes wander. */
  roughness: number;
  /** rough's `bowing`: how much a straight line bends in the middle. */
  bowing: number;
  /** rough's `maxRandomnessOffset`, in SCENE UNITS rather than the library's pixel-era default. */
  maxOffsetUnits: number;
}

export interface BoardPreset {
  /** The `StyleId` this draws, so the renderer and the catalog agree on one key. */
  id: string;
  /**
   * Stroke width in SCENE UNITS, emitted as `--stroke-w` on the root.
   *
   * On the root rather than per element, because that is what makes a look-level restyle a handful
   * of custom-property writes instead of a walk over every element (§2.3's "< 50 ms, 0 calls").
   */
  strokeUnits: number;
  /**
   * The size a label takes when the grammar gives it none.
   *
   * `box`, `ell`, `circ` and `arr` have a label string slot and NO size slot, so most board text
   * arrives sizeless and this is its only source. Floored against R4 at render time, never below it.
   */
  labelFontUnits: number;
  /** §3.1's "preset extras": `o`, `p` and `k` aliased onto real board variables. */
  extras: Readonly<Record<ExtraLetter, BoardVar>>;
  /**
   * How a node arrives when the scene gave it no verb of its own (§3.1: "each preset defines a
   * default enter verb").
   *
   * It runs at t=0 for the clock's default duration, with no cue: a node under `@s3` still draws at
   * t=0 (D11), so gating its arrival on a cue would contradict the rule that the opening frame is a
   * complete picture. An explicit verb on a node suppresses its enter, so a scene that writes
   * `fade sun` gets one animation rather than two competing for the same attribute.
   *
   * A string rather than an enum because the grammar's verb set lives in `commandTable.ts`, which
   * this file must not import (it would pull the parser into the preset table). `coverage.test.ts`
   * pins every value to a verb the tween core actually ships — a typo here is a silent no-enter,
   * which looks exactly like a board that simply does not animate.
   */
  enterVerb: string;
  /**
   * `null` draws R2's exact geometry; a value hands the shape to rough.js (`renderers/rough.ts`).
   *
   * The field the catalog's `renderer` is reconciled against: `coverage.test.ts` asserts
   * `renderer === "sketch"` **if and only if** this is non-null, in both directions. A sketch style
   * claimed with `null` would draw flat geometry and report success, and a flat style claimed with a
   * `RoughStyle` would quietly redraw the reference look by hand.
   */
  sketch: RoughStyle | null;
}
