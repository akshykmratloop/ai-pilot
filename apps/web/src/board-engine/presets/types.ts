/**
 * What a preset changes about the drawing, as data the renderer reads.
 *
 * The board keeps its own table rather than extending `StyleRecord`, because `importHygiene.test.ts`
 * forbids a value import of `@aipilot/protocol` from this directory: that barrel imports Zod on its
 * first line and the whole eager board bundle is 120 KB gzip (§3.11). So this duplicates the ID SET,
 * never the records, and `coverage.test.ts` is what keeps the two in agreement.
 *
 * Deliberately NOT here: `enterVerb`, a boil rate and a per-preset font stack, all three of which
 * §3.1 lists as things a preset selects. Nothing in this slice consumes them — there is no tween core
 * for an enter verb, no rough.js for a boil rate, and every element is emitted with
 * `font-family="var(--board-font)"` so one stack serves every preset. Part 4's C5 amendment says
 * carrying an unused field and calling it extensibility is not acceptable, and says it about exactly
 * this shape, so they arrive in slice 2b beside their consumers.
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
}
