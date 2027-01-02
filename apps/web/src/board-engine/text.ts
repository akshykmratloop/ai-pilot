/**
 * Label text for the board: sanitized, then bounded in VISIBLE characters.
 *
 * Reimplemented rather than imported from `packages/protocol/src/sanitize.ts`, which does the same
 * work for prose. That module's first line imports Zod, and everything in this directory is
 * compiled into `board.iife.js`, whose whole eager budget is 120 KB gzip (plan §3.11) — pulling a
 * schema library into the sandbox to reuse four string operations would spend most of it. The
 * operations are mirrored deliberately, and `text.test.ts` pins the cases that prove they agree.
 */

/**
 * C0 and C1 controls. A property class, so no `eslint-disable` is needed to express it.
 *
 * The replacement is `""`, matching `cleanText`'s strip and NOT the `" "` that
 * `visual-runtime/messages.ts` passes the shared `replaceControlChars`: that call is formatting an
 * error string, where a space keeps words apart. A control character inside a board label must
 * vanish instead of padding the label toward its cap.
 *
 * Tab, LF and CR survive this pass and are collapsed to a single space by `SPACE_RUN` below, which
 * is not the same as keeping them: a board label occupies one text node on one line, so a newline
 * in it is a model mistake. But deleting it outright would glue the words either side of it
 * together — "sun\nand leaf" became "sunand leaf" before a test caught it — and a label that reads
 * as one wrong word is worse than one with a space in it.
 */
const CONTROLS = /\p{Cc}/gu;
const KEEP_CONTROL = new Set(["\t", "\n", "\r"]);

/**
 * Every invisible formatting character by category: zero-width spaces, bidi marks and overrides,
 * word joiners, the BOM, soft hyphens and the assigned tag characters. Mirrors `sanitize.ts:42`.
 *
 * The bidi overrides are the reason this runs even though labels reach the DOM only through
 * `textContent`: U+202E reverses the DISPLAY order of everything after it, so a label can read
 * backwards on the board without containing any markup at all.
 */
const INVISIBLE = /[\p{Cf}\p{Zl}\p{Zp}]/gu;

/**
 * ZWNJ and ZWJ survive the strip. They are Devanagari's conjunct break and half-form joiner —
 * removing them does not tidy a Hindi label, it spells a different word (requirement C3).
 */
const KEEP_FORMAT = new Set(["‌", "‍"]);

/** Runs of any remaining space collapse to one; labels are single-line by construction. */
const SPACE_RUN = /\s+/gu;

const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Visible characters, not code points. Devanagari averages about 1.66 code points per visible
 * character, so counting code points silently costs Hindi ~38% of every limit.
 */
export function graphemeCount(value: string): number {
  // Driven by hand rather than spreading, which would allocate a segment object per character.
  const segments = GRAPHEMES.segment(value)[Symbol.iterator]();
  let count = 0;
  while (!segments.next().done) count += 1;
  return count;
}

/**
 * The first `count` VISIBLE characters — the `type` verb's progressive reveal.
 *
 * Here rather than in `tween/verbs.ts` because this file owns every grapheme decision in the engine,
 * including the one segmenter instance: `type` runs on an animation frame, and constructing an
 * `Intl.Segmenter` per frame is expensive enough to show up on a board with several typing labels.
 *
 * Slicing by grapheme and not by code unit is requirement C3 happening in motion. `"कृषि".slice(0, 2)`
 * cuts between a consonant and its matra and renders as a broken cluster, which on a Hindi board is a
 * teaching error rather than a cosmetic one.
 */
export function graphemePrefix(value: string, count: number): string {
  if (count <= 0) return "";
  let taken = 0;
  let end = 0;
  for (const { segment } of GRAPHEMES.segment(value)) {
    if (taken >= count) break;
    end += segment.length;
    taken += 1;
  }
  return value.slice(0, end);
}

/**
 * NFC is applied on BOTH sides of the strip, and both passes are load-bearing.
 *
 * Before, so a character that normalises into a control or an invisible cannot slip past. After,
 * because removing an invisible can leave two characters adjacent that NFC then composes — the
 * protocol sanitizer's docblock cites क + ZWSP + nuqta. Without the second pass the function is not
 * idempotent, and the parser runs it on text the producer may have run it on already.
 */
export function cleanLabel(value: string): string {
  return value
    .normalize("NFC")
    .replace(CONTROLS, (char) => (KEEP_CONTROL.has(char) ? char : ""))
    .replace(INVISIBLE, (char) => (KEEP_FORMAT.has(char) ? char : ""))
    .normalize("NFC")
    .replace(SPACE_RUN, " ")
    .trim();
}

export interface BoundedLabel {
  text: string;
  /** True when the cap cut the label, which the parser reports as a repair rather than a skip. */
  truncated: boolean;
  /** True when sanitizing removed something, so a silently altered label is still visible. */
  stripped: boolean;
}

/**
 * Cleans a label and cuts it to `max` VISIBLE characters at a grapheme boundary.
 *
 * Truncating, not rejecting, is a stated deviation from `.claude/rules/validation.md`. That rule
 * governs request boundaries, where a 400 goes back to a caller who can fix the input; a model
 * mid-stream is not such a caller, and dropping the line would drop the shape the label belongs to
 * and blank part of the picture — which is what requirement G5 forbids. Cutting on a grapheme
 * boundary is what keeps the cut from landing inside a Devanagari conjunct and rendering a broken
 * glyph (C3).
 */
export function boundLabel(value: string, max: number): BoundedLabel {
  const text = cleanLabel(value);
  const stripped = text !== value;
  if (graphemeCount(text) <= max) return { text, truncated: false, stripped };

  let kept = "";
  let count = 0;
  for (const { segment } of GRAPHEMES.segment(text)) {
    if (count >= max) break;
    kept += segment;
    count += 1;
  }
  // Trailing space is possible when the cut lands after a word; it would count toward the cap and
  // render as a gap before the ellipsis the renderer may add.
  return { text: kept.trimEnd(), truncated: true, stripped };
}
