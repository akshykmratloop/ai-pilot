/**
 * The §3.1 grammar as data: every command and verb, with the shape of its arguments.
 *
 * Split from `commands.ts`, which holds the logic that reads this table. The plan's file list named
 * six engine files and this is a seventh — taken because the 200-line cap is a hard rule and the
 * full table plus its validation does not fit in one file. Splitting data from logic is the division
 * that keeps both readable; the alternative (a terse encoded string per command) would fit and be
 * unreviewable.
 */

import { CAPS, type NodeFamily } from "./sceneGraph";

/**
 * What one argument slot accepts.
 *
 * `ref` is a slot that names ANOTHER node, which is what makes "a verb naming an unknown id is
 * malformed" decidable per command rather than guessed. `anchor` is `arr`'s from/to, which §3.1
 * allows to be either an id or a bare `x,y` pair (G12).
 */
export type Slot = "number" | "string" | "color" | "ref" | "anchor" | "glyph" | "keyword";

export interface CommandSpec {
  family: NodeFamily;
  /** Slots after the command's own id, in order. */
  slots: readonly Slot[];
  /** How many of `slots` must be present; the rest are optional tail slots. */
  required: number;
  /** A repeating tail, for `poly`'s coordinate pairs and `seq`'s message list. */
  repeat?: Slot;
  /** False for the handful of commands that carry no id of their own (`cam`, `cap`, `env`, `post`). */
  hasId?: false;
  /**
   * True for `3d`, the one command whose id does NOT come first: §3.1 writes
   * `3d sph <id> <x y z> …`, so the primitive keyword precedes the id.
   */
  idAfterKeyword?: true;
  /** Legal values for a leading `keyword` slot, e.g. chart kinds or 3D primitives. */
  keywords?: readonly string[];
  /**
   * Grapheme cap for this command's quoted strings, when it is not a plain label.
   *
   * §3.1 gives different classes very different room (G10): a board label is 60, a `tex` expression
   * 200, a caption 200, a layout's node list 400, a chart's data 400, a `path` 600. Capping every
   * string at 60 would silently drop nodes off the end of a five-item flow and data points off the
   * end of a chart, which reads as the model omitting them.
   */
  stringCap?: number;
}

const N: Slot = "number";
const S: Slot = "string";
const C: Slot = "color";

export const PRIMITIVES_3D = [
  "sph",
  "box",
  "cyl",
  "cone",
  "tor",
  "pln",
  "ring",
  "star",
  "line",
  "spr",
] as const;

export const CHART_KINDS = ["bar", "line", "pie", "donut"] as const;
export const SIM_KINDS = ["pendulum", "projectile", "spring", "orbit", "wave", "gas"] as const;
export const ENV_KINDS = ["room", "dusk", "studio"] as const;
export const LIGHT_KINDS = ["dir", "point"] as const;

/** §3.1's stencil whitelist for `ico`; anything else must be exactly one emoji grapheme (G13). */
export const STENCILS = [
  "sun",
  "leaf",
  "plant",
  "drop",
  "cloud",
  "atom",
  "planet",
  "star",
  "gear",
  "person",
  "bulb",
  "arrow",
  "cell",
] as const;

/** The layout families of §3.1, all sharing `<id> "A|B|C" [x y w h]`. */
const LAYOUT_NAMES = [
  "flow",
  "row",
  "col",
  "tree",
  "ring",
  "grid",
  "venn",
  "mind",
  "arch",
  "journey",
  "timeline",
  "panel",
  "act",
] as const;

function layoutSpec(): CommandSpec {
  return { family: "layout", slots: [S, N, N, N, N], required: 1, stringCap: CAPS.layoutList };
}

const SHAPES: Record<string, CommandSpec> = {
  // box and ell take w h; circ takes a single r. §3.1 writes them as one row with `<w> <h|r>`.
  box: { family: "shape", slots: [N, N, N, N, S, C], required: 4 },
  ell: { family: "shape", slots: [N, N, N, N, S, C], required: 4 },
  circ: { family: "shape", slots: [N, N, N, S, C], required: 3 },
  line: { family: "shape", slots: [N, N, N, N, C], required: 4 },
  arr: { family: "shape", slots: ["anchor", "anchor", S, C], required: 2 },
  poly: { family: "shape", slots: [N, N], required: 2, repeat: N },
  path: { family: "shape", slots: [S, C], required: 1, stringCap: CAPS.path },
  txt: { family: "shape", slots: [N, N, S, N, C], required: 3 },
  ico: { family: "shape", slots: [N, N, "glyph", N], required: 3 },
  tex: { family: "shape", slots: [N, N, S], required: 3, stringCap: CAPS.tex },
  lbl: { family: "shape", slots: [S], required: 1 },
};

const DATA: Record<string, CommandSpec> = {
  chart: {
    family: "data",
    slots: ["keyword", N, N, N, N, S],
    required: 6,
    keywords: CHART_KINDS,
    stringCap: CAPS.chartData,
  },
  plot: { family: "data", slots: [N, N, N, N, S, N, N], required: 7, stringCap: CAPS.chartData },
  num: { family: "data", slots: [N, N, N, N, S, N], required: 5 },
  slider: { family: "data", slots: [N, N, N, S, N, N, N], required: 7 },
  sim: { family: "data", slots: ["keyword"], required: 1, keywords: SIM_KINDS },
};

const SPATIAL: Record<string, CommandSpec> = {
  // `3d <primitive> <id> <x y z> <size…>` — the primitive precedes the id, which `idAfterKeyword`
  // tells `partsOf`. The slots below are what follows the id.
  "3d": {
    family: "object3d",
    slots: [N, N, N, N, C],
    required: 4,
    keywords: PRIMITIVES_3D,
    idAfterKeyword: true,
  },
  cam3: { family: "camera", slots: [N, N, N, N, N, N], required: 3, hasId: false },
  // §3.1 gives `light` no id of its own: `light dir|point <x y z> [col]`.
  light: {
    family: "light",
    slots: ["keyword", N, N, N, C],
    required: 4,
    hasId: false,
    keywords: LIGHT_KINDS,
  },
  env: { family: "light", slots: ["keyword"], required: 1, hasId: false, keywords: ENV_KINDS },
  post: { family: "camera", slots: ["keyword", N], required: 2, hasId: false, repeat: "keyword" },
  cam: { family: "camera", slots: [N, N, N], required: 3, hasId: false },
  cap: { family: "shape", slots: [S], required: 1, hasId: false, stringCap: CAPS.caption },
};

export const COMMANDS: ReadonlyMap<string, CommandSpec> = new Map([
  ...Object.entries(SHAPES),
  ...Object.entries(DATA),
  ...Object.entries(SPATIAL),
  ...LAYOUT_NAMES.map((name) => [name, layoutSpec()] as const),
  // `seq <id> "A,B,C" "A>B:msg"…` is the one layout with a repeating string tail.
  [
    "seq",
    {
      family: "layout",
      slots: [S],
      required: 1,
      repeat: S,
      stringCap: CAPS.layoutList,
    } as CommandSpec,
  ],
]);

/**
 * The 15 verbs of §3.1, each with ONE explicit token sequence after the verb name.
 *
 * §3.1 writes these in a paren notation that is inconsistent about whether the target is inside the
 * parens: `move(x y)` omits it, while `orbit(id r speed|cam3 axis speed)` includes it — `cam3` can
 * only be the target, since the camera is what orbits. No single reading of that notation covers
 * both, so none is stated and each verb carries its own sequence instead (decision G14). The five
 * that forced an interpretation are logged as §3.1 errata for the 1.21 agenda.
 */
export interface VerbSpec {
  slots: readonly Slot[];
  required: number;
  /** An alternative whole form, selected when the target matches `altTarget`. */
  alt?: { target: string; slots: readonly Slot[]; required: number };
  /** Fewer arguments than `required` is legal, with the named default filling the gap. */
  optionalRef?: boolean;
}

/** Zero-argument verbs. `hi` may address a child as `id.member` (G2). */
export const PLAIN_VERBS = [
  "draw",
  "fade",
  "pop",
  "spin",
  "pulse",
  "wave",
  "type",
  "glow",
  "shake",
  "hi",
] as const;

const VERB_ENTRIES: [string, VerbSpec][] = [
  ...PLAIN_VERBS.map((verb): [string, VerbSpec] => [verb, { slots: [], required: 0 }]),
  ["move", { slots: [N, N], required: 2 }],
  ["count", { slots: [N, N], required: 2 }],
  ["flow", { slots: [C], required: 1 }],
  ["morph", { slots: ["ref"], required: 1 }],
  [
    "orbit",
    {
      // `orbit <id> <centre-id> <r> <speed>`, and the 3-token `orbit <id> <r> <speed>` with the
      // centre defaulting to the scene origin. Decidable by arity: a centre-id is never a number.
      slots: ["ref", N, N],
      required: 3,
      optionalRef: true,
      // `orbit cam3 <axis> <speed>`: `cam3` is a literal in the TARGET slot, axis is x, y or z.
      alt: { target: "cam3", slots: ["keyword", N], required: 2 },
    },
  ],
];

export const VERBS: ReadonlyMap<string, VerbSpec> = new Map(VERB_ENTRIES);

export const ORBIT_AXES = ["x", "y", "z"] as const;

/** `mod`, `del`, `clr` and `S` are ordered timeline entries, not parse-time mutations (G5). */
export const PATCH_COMMANDS = new Set(["mod", "del", "clr", "s"]);
