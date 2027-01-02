/**
 * Is this string SVG path data, by the published grammar?
 *
 * `path <id> "M…"` is the one command whose argument reaches the DOM as the model wrote it:
 * `renderers/svg.ts`'s `freePath` sets `d` directly, bounded only by `CAPS.path`'s 600 graphemes.
 * So `path p "url(#x)"` parsed cleanly, drew an invisible element, and was reported as a success —
 * a silent blank shape, which is the failure K3 and G5 are about.
 *
 * It matters more now that a second renderer exists. rough's generator runs its own path parser and
 * **throws** on input like this (measured: `url(#x)` → `TypeError`, `M0 0 C` → "Path data ended
 * short"), and a throw inside `render()` becomes a whole-scene `render_error` — one bad line
 * blanking a board that was otherwise fine.
 *
 * **Validate, never rewrite.** A model's path data is its own; trimming or repairing it would mean
 * drawing an instruction the author did not write. An invalid `d` makes the line a `malformed` skip
 * (`entries.ts`), exactly as a non-finite coordinate already does, and the rest of the scene draws.
 *
 * **Strictly the published grammar, no heuristic.** A scanner that demanded separators would reject
 * `M10-5L1.5.5`, which every browser renders and which minified SVG in any training set makes a
 * realistic model output — and each wrongly rejected line is a line the student does not see. So
 * numbers are matched AT THE CURSOR and a separator is optional: a number ends at the first
 * character that cannot extend it. The arc flags are read as single characters for the same reason,
 * because `a5 5 0 0110 10` is legal and a number scan would swallow `0110` whole.
 */

import type { Token } from "./tokens";

/** Arguments per command letter, case-insensitive (§ SVG path grammar). */
const ARITY: ReadonlyMap<string, number> = new Map([
  ["m", 2],
  ["l", 2],
  ["t", 2],
  ["h", 1],
  ["v", 1],
  ["c", 6],
  ["s", 4],
  ["q", 4],
  ["a", 7],
  ["z", 0],
]);

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const WHITESPACE = new Set([" ", "\t", "\n", "\r", "\f"]);

interface Scan {
  readonly text: string;
  index: number;
}

/**
 * Consumes whitespace, and at most ONE comma where a comma is allowed.
 *
 * One, because the grammar's `comma-wsp` permits a single separator: `M0,,0` is not a path with an
 * empty argument, it is a malformed path, and a scanner that shrugged at it would accept data the
 * renderer then has to guess about.
 */
function skipSeparators(scan: Scan, allowComma: boolean): void {
  let comma = false;
  while (scan.index < scan.text.length) {
    const char = scan.text[scan.index] ?? "";
    if (WHITESPACE.has(char)) scan.index += 1;
    else if (char === "," && allowComma && !comma) {
      comma = true;
      scan.index += 1;
    } else break;
  }
}

function takeNumber(scan: Scan): boolean {
  skipSeparators(scan, true);
  const match = NUMBER.exec(scan.text.slice(scan.index));
  if (match === null) return false;
  scan.index += match[0].length;
  return true;
}

/** An arc's sweep and large-arc flags: exactly one character, `0` or `1`. */
function takeFlag(scan: Scan): boolean {
  skipSeparators(scan, true);
  const char = scan.text[scan.index];
  if (char !== "0" && char !== "1") return false;
  scan.index += 1;
  return true;
}

/** One argument set for `letter`. On failure the cursor is left where the caller must reset it. */
function takeArguments(scan: Scan, letter: string): boolean {
  const lower = letter.toLowerCase();
  if (lower === "a") {
    // rx ry rotation, then the two flags, then the endpoint — the flags are why `a` is not a count.
    return (
      takeNumber(scan) &&
      takeNumber(scan) &&
      takeNumber(scan) &&
      takeFlag(scan) &&
      takeFlag(scan) &&
      takeNumber(scan) &&
      takeNumber(scan)
    );
  }
  const arity = ARITY.get(lower) ?? 0;
  for (let taken = 0; taken < arity; taken += 1) if (!takeNumber(scan)) return false;
  return true;
}

/**
 * One command letter and every argument set that follows it.
 *
 * Repeated sets are the implicit-command rule: `M0 0 10 10` is a move and then a line, and
 * `c` with twelve numbers is two curves. The FIRST set must parse — a letter with no arguments is
 * malformed — while a later one that does not parse simply ends the command, because what follows
 * is the next letter.
 */
function takeCommand(scan: Scan, letter: string): boolean {
  const arity = ARITY.get(letter.toLowerCase());
  if (arity === undefined) return false;
  scan.index += 1;
  if (arity === 0) return true;
  let sets = 0;
  for (;;) {
    const mark = scan.index;
    if (!takeArguments(scan, letter)) {
      scan.index = mark;
      return sets > 0;
    }
    sets += 1;
    skipSeparators(scan, true);
    if (!NUMBER.test(scan.text.slice(scan.index))) return true;
  }
}

/**
 * The same question asked of a parsed `path` line: is the string it carries path data?
 *
 * Here rather than inside `pushNode`, which is already near the 40-line function limit — a limit
 * eslint does not enforce (it checks `max-lines` only), so one a reader has to keep.
 */
export function validPathData(bounded: readonly Token[]): boolean {
  const first = bounded.find((token) => token.kind === "string");
  return first !== undefined && first.kind === "string" && isPathData(first.value);
}

export function isPathData(data: string): boolean {
  const scan: Scan = { text: data, index: 0 };
  skipSeparators(scan, false);
  // A path must open with a moveto. Anything else has no start point, so the first segment is
  // undefined — and `"` or `<` or `url(` fails here rather than deeper in, which is the point.
  const opening = scan.text[scan.index];
  if (opening !== "M" && opening !== "m") return false;
  while (scan.index < scan.text.length) {
    const letter = scan.text[scan.index];
    if (letter === undefined || !takeCommand(scan, letter)) return false;
    skipSeparators(scan, false);
  }
  return true;
}
