/**
 * §3.1's colour model: a one-letter token becomes a CSS variable, never a raw hex.
 *
 * That indirection is the whole mechanism behind requirement E4 and §2.3's "look-level restyle
 * < 50 ms, 0 calls" — changing preset rewrites a few custom properties on the SVG root and every
 * element repaints without being rebuilt or re-parsed.
 *
 * §3.1 maps six of the ten accepted letters to a board variable, calls `o`, `p` and `k` "preset
 * extras" and `m` the mood accent. Measured before this file was written: `design/tokens.ts` defines
 * board colours for exactly the six. Left alone, `fill="var(--accent-mood)"` resolves to the empty
 * string and the element paints black on a near-black board — invisible, reporting nothing. So the
 * extras are per-preset aliases onto the eight real variables and `m` carries a CSS fallback. Stated
 * plainly because it is a real limit: until task 4.1 widens the board palette, `o`, `p` and `k` are
 * aliases, not distinct hues.
 */

import type { BoardPreset, BoardVar, ExtraLetter } from "./presets/types";

/**
 * The six letters every preset shares (§3.1).
 *
 * A `Map`, never a plain object — the same rule `entries.ts` applies to declared ids, and for the
 * same reason. A colour token is model-chosen, and an object here answers `constructor` with
 * `Object`, which is not `undefined`, so the lookup would succeed and emit
 * `fill="var(function Object() { … })"`. The test for that failed on the first run of this file.
 */
const FIXED: ReadonlyMap<string, BoardVar> = new Map([
  ["w", "--chalk"],
  ["d", "--chalk-dim"],
  ["y", "--accent-1"],
  ["b", "--accent-2"],
  ["g", "--accent-3"],
  ["r", "--accent-4"],
]);

const EXTRA_LETTERS: readonly string[] = ["o", "p", "k"];

/**
 * `m` is §8's per-mood accent, which task 4.5 defines and nothing sets today.
 *
 * A CSS variable fallback rather than a lookup, so the element paints the warm yellow now and picks
 * up the real mood hue the moment `--accent-mood` exists, with no change here. It also writes no hex
 * literal, which `design/tokens.drift.test.ts` would fail on anywhere outside `design/tokens.ts`.
 */
const MOOD = "var(--accent-mood, var(--accent-1))";

/** What the renderer paints with when a colour cannot be resolved at all. */
const UNRESOLVED: BoardVar = "--chalk";

export interface Colour {
  /** A CSS value ready for a `fill` or `stroke` attribute. */
  value: string;
  /**
   * True when the token could not be resolved and `--chalk` was substituted.
   *
   * The caller turns this into a repair, so a palette gap is visible in the same channel as a
   * truncated label rather than being silently absorbed into the drawing.
   */
  fellBack: boolean;
}

function isExtra(token: string): token is ExtraLetter {
  return EXTRA_LETTERS.includes(token);
}

/**
 * Resolves one colour token against one preset.
 *
 * `#hex` passes through: the tokeniser already required `/^#([0-9a-f]{3}|[0-9a-f]{6})$/i` (G9), so
 * there is no path from model text to an arbitrary attribute value. Everything else is a letter or
 * it is not a colour.
 */
export function colourFor(token: string, preset: BoardPreset): Colour {
  if (token.startsWith("#")) return { value: token, fellBack: false };
  if (token === "m") return { value: MOOD, fellBack: false };

  const fixed = FIXED.get(token);
  if (fixed !== undefined) return { value: `var(${fixed})`, fellBack: false };

  if (isExtra(token)) {
    const alias = preset.extras[token];
    return { value: `var(${alias})`, fellBack: false };
  }

  return { value: `var(${UNRESOLVED})`, fellBack: true };
}

/**
 * The colour an element takes when its command declared none.
 *
 * `--chalk` is the board's "main text/lines" role (`BOARD_ROLES` in `design/tokens.ts`), so an
 * undecorated shape looks like chalk, which is what the board is. Not a fallback: declaring no
 * colour is legal in every §3.1 shape row, so this is the intended default and reports nothing.
 */
export function defaultColour(): Colour {
  return { value: `var(${UNRESOLVED})`, fellBack: false };
}
