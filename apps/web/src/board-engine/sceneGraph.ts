/**
 * The parsed shape of a SceneScript document, and the caps §3.1 puts on it.
 *
 * One ORDERED list of entries rather than separate `nodes`/`verbs`/`patches` arrays. Grammar
 * decision G5: `mod`, `del` and `clr` are timeline entries, not parse-time mutations. Applying a
 * `del` while parsing would delete a node before it was ever drawn — and under `@s2` it would
 * delete it before the narration that introduces it — so duplicate-id detection and re-adding after
 * a delete (G16) would both be undefined. Keeping one spine means the executor replays the
 * document in the order the model wrote it, which is the order the student hears.
 */

/** Every bound §3.1 states, in one place so the parser and its tests cannot disagree. */
export const CAPS = {
  /** 80 2D objects, 60 3D (§3.1). A layout counts as ONE object toward this (G17). */
  objects2d: 80,
  objects3d: 60,
  verbs: 40,
  /** Graphemes, not code points — see `text.ts`. */
  label: 60,
  tex: 200,
  caption: 200,
  path: 600,
  layoutList: 400,
  chartData: 400,
  /** `@s<N>`: 0..39, bounded by the verb cap because a cue past it can never fire (G11). */
  maxSentenceCue: 39,
  /** `@<sec>`: R11 caps a loop at 12 s, so a cue beyond a minute is a model error (G11). */
  maxSecondCue: 60,
  /** Ids are `^[a-z][a-z0-9_]{0,11}$` — §3.8's letter-initial rule at §3.1's length (G3). */
  id: 12,
} as const;

/** 2D canvas is 160 x 100 units (§3.1); 3D is world units clamped to +/-200 per axis (G6). */
export const BOUNDS = {
  canvasWidth: 160,
  canvasHeight: 100,
  world: 200,
  /** Seconds. A delay or duration past the loop cap cannot be seen. */
  time: 60,
} as const;

export type NodeFamily = "shape" | "layout" | "data" | "object3d" | "camera" | "light";

/** A cue resolved to what it anchors to; `sentence` is 0-based narration index. */
export type Cue = { at: "sentence"; index: number } | { at: "second"; seconds: number };

/** A verb argument is either a number or a reference to another node's id. */
export type VerbArg = { kind: "number"; value: number } | { kind: "ref"; id: string };

export interface SceneNode {
  line: number;
  family: NodeFamily;
  command: string;
  id: string;
  numbers: number[];
  strings: string[];
  /** A palette token (`y`, `b`, ...) or a `#hex`; null when the command declared no colour. */
  color: string | null;
  /**
   * The ids or `x,y` pairs an `arr` connects, in order (G12). Empty for every other command.
   *
   * Held separately from `numbers`/`strings` because an anchor is a `word` token and used to be
   * dropped entirely — an arrow reached the renderer not knowing what it joined.
   */
  anchors: readonly string[];
  /** `ico`'s stencil name or emoji (G13); null elsewhere. */
  glyph: string | null;
  /**
   * The variant a command selects: a `3d` primitive, a `chart` kind, a `sim` model, a `light` type,
   * an `env` preset. Null when the command has no variant.
   */
  keyword: string | null;
  options: Readonly<Record<string, string>>;
  cue: Cue | null;
}

export interface SceneVerb {
  line: number;
  verb: string;
  /** The object the verb acts on. `hi` may address a child as `id.member` (G2). */
  target: string;
  args: readonly VerbArg[];
  cue: Cue | null;
  delaySeconds: number | null;
  durationSeconds: number | null;
  loop: boolean;
}

export type ScenePatch =
  | { line: number; op: "mod"; id: string; options: Readonly<Record<string, string>> }
  | { line: number; op: "del"; id: string }
  | { line: number; op: "clr" }
  | { line: number; op: "restyle"; preset: string };

export type SceneEntry =
  | ({ entry: "node" } & SceneNode)
  | ({ entry: "verb" } & SceneVerb)
  | ({ entry: "patch" } & ScenePatch);

export interface SceneDoc {
  /**
   * The EFFECTIVE preset: the last `S` the document executed, which a trailing restyle line can
   * move away from the header. Exposed rather than silently preferred over `Scene.preset`, because
   * `board.ts` promises the item's `style` is "what the classroom's style control reads" — so a
   * header that disagrees is reported as a repair and the producer reconciles the two.
   */
  preset: string;
  /**
   * The PRODUCER's preset, echoed from `SceneInput.preset` — the style in force on line 1.
   *
   * Two fields because "the style this document ends in" and "the style this document opens in" are
   * different questions, and slice 2c found out the hard way that one field answering both is one
   * field answering the wrong one. `render.ts` needs the opening value and had only `preset`, so a
   * document with no line-1 header and a trailing `S whiteboard` OPENED in whiteboard — the exact
   * outcome its own precedence rule is written to prevent. Three tests asserted otherwise and passed
   * for a year, because every preset they named was one this renderer could not draw and the
   * fallback quietly produced the expected answer.
   *
   * An echo of the input rather than tracked state, so it cannot drift: nothing writes it.
   */
  itemPreset: string;
  lang: string;
  caption: string | null;
  entries: readonly SceneEntry[];
}

/** A line that produced no node at all. Only these count toward the 1.8a gate. */
export interface Skip {
  line: number;
  /** `unknown` = not in the grammar (what the gate measures); `malformed` = right command, bad arguments. */
  reason: "unknown" | "malformed";
  /** Provenance. `"exception"` means our own code threw, not that the model was wrong. */
  code: string;
  detail: string;
}

/**
 * A line that WAS executed, after the parser fixed something. Reported beside the skips and
 * asserted in tests, but never counted as a skipped line — recording a repaired label as a skip
 * would inflate the very "<= 2 skipped lines" gate this separation exists to keep honest.
 */
export interface Repair {
  line: number;
  /**
   * `unsketched`: a sketch preset's node fell back to R2's flat geometry because rough.js threw on
   * it. The line executed and the shape IS on the board, so it is a repair and never a skip — and it
   * is reported rather than swallowed, because a silent catch here would hide the one case the
   * renderer's guard exists for (rough's path parser rejects the arc flag shorthand that every
   * browser renders).
   */
  kind: "truncated" | "clamped" | "header_mismatch" | "invisible_stripped" | "unsketched";
  detail: string;
}

export interface ParseResult {
  doc: SceneDoc;
  skipped: Skip[];
  repairs: Repair[];
  /** How many input lines were consumed, so an incremental executor resumes without re-firing. */
  consumedLines: number;
  /** A trailing partial line held back on a streaming prefix. Never a skip. */
  pending: string | null;
}

/** Clamps into a closed range, rejecting the values that silently poison arithmetic. */
export function clampNumber(value: number, min: number, max: number): number | null {
  if (!Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

/** Counts objects the way the caps do: a layout is one object however many children it expands to. */
export function objectCountOf(entries: readonly SceneEntry[]): { flat: number; spatial: number } {
  let flat = 0;
  let spatial = 0;
  for (const entry of entries) {
    if (entry.entry !== "node") continue;
    if (entry.family === "object3d") spatial += 1;
    else if (entry.family !== "camera" && entry.family !== "light") flat += 1;
  }
  return { flat, spatial };
}
