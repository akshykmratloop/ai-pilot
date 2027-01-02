/**
 * A `SceneDoc` becomes an `<svg>` element: the opening frame of the picture, at t=0.
 *
 * **Why t=0 and not the end state.** G5 made `mod`, `del` and `clr` ordered timeline entries rather
 * than parse-time mutations. Folding them here would show a student the end of an animation before
 * it plays, and a `del` would erase a node that was never drawn — the outcome G5 exists to prevent.
 * So they are reported as `needs_timeline` and slice 2b's tween core replays them in order.
 *
 * **Verbs are resolved, not executed.** Until slice 2b a verb was ignored and not even reported,
 * because a renderer with no time axis had nothing to say about an instruction about time. It now
 * binds each verb to the node it addresses and hands the clock `ResolvedVerb[]`; a verb whose target
 * never drew is reported as `no_target`. Resolution happens in a POST-PASS (`renderVerbs.ts`),
 * because G12 lets `pulse leaf` precede `ico leaf` exactly as it lets an arrow name a later target.
 *
 * **Cue-gated nodes are drawn.** A `@s3` node is a node; a t=0 frame that respected cues would be an
 * empty board, which is R11's failure (K3), not a correct opening frame.
 */

import { createSvg, setAttr, setVar, units } from "./dom";
import {
  CANVAS_CENTRE,
  anchorOn,
  centreOf,
  geometryOf,
  type Geometry,
  type Point,
} from "./geometry";
import { declaredCentre, renderedNode, type RenderedNode, type ResolvedVerb } from "./renderNode";
// Re-exported so `index.ts` and every existing importer keep reading these from `./render`.
export type { RenderedNode, ResolvedVerb } from "./renderNode";
import { presetFor } from "./presets/index";
import type { BoardPreset } from "./presets/types";
import {
  drawArrow,
  drawShape,
  drawsCommand,
  type DrawnNode,
  type RenderContext,
} from "./renderers/svg";
import { enterVerbs, resolveVerbs } from "./renderVerbs";
import { BOUNDS, type Repair, type SceneDoc, type SceneEntry, type SceneNode } from "./sceneGraph";

export type UnrenderedReason = "no_renderer" | "unknown_anchor" | "needs_timeline" | "no_target";

export interface Unrendered {
  line: number;
  command: string;
  reason: UnrenderedReason;
}

/**
 * The floor used until a level reaches the board.
 *
 * `SceneInput` carries `text`, `preset` and `lang` and no level, so the producer cannot compute the
 * option until slice 4. This is `fontFloorPx("primary", "hi") / 8` — the stricter of the two
 * defaults — so the gap errs toward legible text rather than toward a 14 px Hindi label.
 * `render.test.ts` imports `fontFloorPx` and pins the arithmetic, so the two cannot drift.
 */
export const DEFAULT_FONT_FLOOR_UNITS = 2;

export interface RenderOptions {
  /** The producer's preset, from `BoardItem.style`. Tier 1 of the opening-preset precedence. */
  preset?: string;
  /** R4's floor in SCENE UNITS: `fontFloorPx(level, lang) / (frameWidthPx / 160)`. */
  fontFloorUnits?: number;
}

export interface RenderResult {
  root: SVGSVGElement;
  /** Commands that parsed cleanly and still drew nothing, each with its line. */
  unrendered: Unrendered[];
  repairs: Repair[];
  /** True when the opening preset is not one this renderer draws. */
  fellBack: boolean;
  /** Every node that drew, by id — what a verb addresses. */
  nodes: ReadonlyMap<string, RenderedNode>;
  /**
   * Verbs whose target resolved, with the target bound.
   *
   * The clock takes THIS and never the Map plus a raw `SceneVerb`, so a verb is resolved in exactly
   * one place. Resolving twice would decide four edges — a dotted `id.member`, a null `centre`, the
   * literal `cam3`, `orbit`'s omitted centre — once here for reporting and once there for
   * animating, and the two could drift. Every verb missing from this list appears in `unrendered`
   * as `no_target`, so the reported set and the skipped set are one set by construction.
   */
  verbs: readonly ResolvedVerb[];
  /**
   * The preset's default enter for each node the scene gave no verb of its own (§3.1, D7).
   *
   * Its own field rather than folded into `verbs`, because the two answer different questions.
   * `verbs` is what the DOCUMENT asked for, and `unrendered` is its negative — the pair is what a
   * repair reads. An enter has no scene line at all, so mixing it in would make every count of
   * "the scene's verbs" include things the scene never said. The clock takes both.
   */
  enters: readonly ResolvedVerb[];
}

/**
 * The opening preset, by one precedence rule.
 *
 * `options.preset` wins because `board.ts` promises the item's `style` is what the classroom's style
 * control reads — the same reason `applyHeader` reports a header disagreement instead of picking a
 * side. The header is second, and only the entry on LINE 1: `entries.ts` pushes no entry at all when
 * the header names an unknown preset, and none when there is no `S` line, so reading "the first
 * restyle entry" would let a trailing `S whiteboard` open the frame.
 *
 * Third is `doc.itemPreset` and NOT `doc.preset`, which is where this rule leaked until slice 2c.
 * `doc.preset` is the EFFECTIVE preset — the last `S` the document executed — so for a document whose
 * header was unrecognised, or that has no header at all, it already holds the trailing restyle's
 * preset and handed back exactly what the line-1 guard above exists to refuse. Nothing caught it
 * because every preset the tests named was undrawable, and `presetFor` fell back to `flat_vector`:
 * the right answer, for the wrong reason, on a board that had not yet been asked to draw a second
 * look. `itemPreset` is the style in force on line 1, which is what "opening" means.
 */
function openingPresetId(doc: SceneDoc, options: RenderOptions): string {
  if (options.preset !== undefined) return options.preset;
  for (const entry of doc.entries) {
    if (entry.entry === "patch" && entry.op === "restyle" && entry.line === 1) return entry.preset;
  }
  return doc.itemPreset;
}

function makeRoot(doc: Document, preset: BoardPreset, floorUnits: number): SVGSVGElement {
  const root = createSvg(doc, "svg");
  setAttr(root, "viewBox", `0 0 ${BOUNDS.canvasWidth} ${BOUNDS.canvasHeight}`);
  setAttr(root, "class", "board-scene");
  // The preset the picture was DRAWN in, recorded on the picture rather than kept by the caller.
  //
  // `restyle()` has to answer "can this be done with variables, or must the geometry be redrawn?",
  // and before slice 2c there was nothing to answer it WITH: it received the root and a target id,
  // and the root said nothing about where it came from. A host-side copy would have been a second
  // description of the same fact, free to drift from the element it describes across a repair, a
  // reconcile or a frame that was handed an existing root.
  //
  // The only non-length custom property the engine writes, and the value is `preset.id` from our own
  // table rather than the id the producer asked for — `presetFor` resolves first, so model text never
  // reaches the style attribute even though `setVar` makes that harmless (see `dom.ts`).
  setVar(root, "--preset", preset.id);
  // Every preset-dependent value lives here, which is what makes a look-level restyle a few writes
  // instead of a walk. The `px` suffix is not cosmetic: a unitless value substituted through var()
  // into `font-size` is invalid CSS, so it would be dropped and the label would inherit 16 px.
  setVar(root, "--stroke-w", units(preset.strokeUnits));
  setVar(root, "--label-size", units(Math.max(preset.labelFontUnits, floorUnits)));
  return root;
}

/** A bare `x,y` anchor (G12), or null when the token is an id. */
function literalPoint(token: string): Point | null {
  const parts = token.split(",");
  if (parts.length !== 2) return null;
  const [x, y] = parts.map(Number);
  if (x === undefined || y === undefined) return null;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

interface End {
  geometry: Geometry | null;
  centre: Point;
  unknown: boolean;
}

function endFor(token: string | undefined, table: ReadonlyMap<string, Geometry>): End {
  if (token === undefined) return { geometry: null, centre: CANVAS_CENTRE, unknown: true };
  const literal = literalPoint(token);
  if (literal !== null) return { geometry: null, centre: literal, unknown: false };
  const geometry = table.get(token);
  if (geometry === undefined) return { geometry: null, centre: CANVAS_CENTRE, unknown: true };
  return { geometry, centre: centreOf(geometry), unknown: false };
}

/**
 * Both ends of an arrow, each pushed out to its shape's border.
 *
 * Centres are resolved first and the borders second, because each border needs the direction of the
 * OTHER end — which is circular if both are computed at once.
 */
function arrowEnds(
  node: SceneNode,
  table: ReadonlyMap<string, Geometry>,
): { ends: [Point, Point]; unknown: boolean } {
  const from = endFor(node.anchors[0], table);
  const to = endFor(node.anchors[1], table);
  return {
    ends: [
      from.geometry === null ? from.centre : anchorOn(from.geometry, to.centre),
      to.geometry === null ? to.centre : anchorOn(to.geometry, from.centre),
    ],
    unknown: from.unknown || to.unknown,
  };
}

/**
 * Pass 1: every node's declared geometry, read from the document rather than the DOM.
 *
 * G12 lets `arr l1 sun leaf` precede `ico leaf`, so at the moment the arrow is built its target does
 * not exist as an element — and jsdom has no `getBBox` to measure it with even when it does.
 */
function geometryTable(entries: readonly SceneEntry[]): ReadonlyMap<string, Geometry> {
  const table = new Map<string, Geometry>();
  for (const entry of entries) {
    if (entry.entry !== "node") continue;
    const geometry = geometryOf(entry.command, entry.numbers);
    if (geometry !== null) table.set(entry.id, geometry);
  }
  return table;
}

function patchReason(entry: Extract<SceneEntry, { entry: "patch" }>, seenHeader: boolean): boolean {
  // The line-1 restyle IS the opening preset, so it is not "unrendered"; any later one is.
  return !(entry.op === "restyle" && entry.line === 1 && !seenHeader);
}

function drawNode(
  ctx: RenderContext,
  node: SceneNode,
  table: ReadonlyMap<string, Geometry>,
  unrendered: Unrendered[],
): DrawnNode | null {
  if (node.command === "arr") {
    const { ends, unknown } = arrowEnds(node, table);
    if (unknown) {
      unrendered.push({ line: node.line, command: "arr", reason: "unknown_anchor" });
    }
    return drawArrow(ctx, node, ends);
  }
  if (!drawsCommand(node.command)) {
    unrendered.push({ line: node.line, command: node.command, reason: "no_renderer" });
    return null;
  }
  return drawShape(ctx, node);
}

/**
 * An `arr` declares anchors, not numbers, so it has no entry in the geometry table — its centre is
 * the midpoint of the two ends that were already resolved for the shaft.
 */
function centreFor(node: SceneNode, table: ReadonlyMap<string, Geometry>): Point | null {
  if (node.command !== "arr") return declaredCentre(node, table);
  const [from, to] = arrowEnds(node, table).ends;
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
}

/**
 * Renders the document into a fresh root.
 *
 * Two `<g>` layers, in §3.1's order: layouts render below free objects. The layout layer is empty in
 * this slice because no layout command draws yet, and it is created anyway — slice 2b's `hi`/`glow`
 * lift and 1.8b's layouts both index into it, and a layer that appears later would reorder a board
 * that was already on screen.
 */
export function render(doc: Document, scene: SceneDoc, options: RenderOptions = {}): RenderResult {
  const lookup = presetFor(openingPresetId(scene, options));
  const floorUnits = options.fontFloorUnits ?? DEFAULT_FONT_FLOOR_UNITS;
  const repairs: Repair[] = [];
  const unrendered: Unrendered[] = [];
  const ctx: RenderContext = { doc, preset: lookup.preset, floorUnits, repairs };

  const root = makeRoot(doc, lookup.preset, floorUnits);
  const layoutLayer = createSvg(doc, "g");
  setAttr(layoutLayer, "class", "layer-layout");
  const freeLayer = createSvg(doc, "g");
  setAttr(freeLayer, "class", "layer-free");
  root.append(layoutLayer, freeLayer);

  const table = geometryTable(scene.entries);
  const nodes = new Map<string, RenderedNode>();
  let seenHeader = false;
  for (const entry of scene.entries) {
    // Verbs are resolved in a post-pass, because G12 lets a verb precede the node it addresses —
    // the same forward reference `geometryTable` exists for. Checking inline would report a verb
    // written above its own node as having no target.
    if (entry.entry === "verb") continue;
    if (entry.entry === "patch") {
      if (patchReason(entry, seenHeader)) {
        unrendered.push({ line: entry.line, command: entry.op, reason: "needs_timeline" });
      } else {
        seenHeader = true;
      }
      continue;
    }
    // `cap` is rendered by the host, outside the board (`BlackboardStage.tsx`), so it is neither
    // drawn here nor reported: it IS rendered, just not by this renderer.
    if (entry.command === "cap") continue;
    const drawn = drawNode(ctx, entry, table, unrendered);
    if (drawn === null) continue;
    const layer = entry.family === "layout" ? layoutLayer : freeLayer;
    // Marks then label, which is the order the flat arrays produced — so z-order is unchanged.
    layer.append(...drawn.marks);
    if (drawn.label !== null) layer.append(drawn.label);
    nodes.set(entry.id, renderedNode(entry, drawn, centreFor(entry, table)));
  }

  const verbs = resolveVerbs(scene.entries, nodes, unrendered);
  const enters = enterVerbs(scene.entries, nodes, lookup.preset.enterVerb);
  return { root, unrendered, repairs, fellBack: lookup.fellBack, nodes, verbs, enters };
}

/**
 * What a restyle did, and therefore what the caller still owes the board.
 *
 * - `"variables"` — done. A few root custom properties moved, no element was touched, §2.3's
 *   "< 50 ms, 0 calls".
 * - `"rerender"` — **nothing was written.** The two looks differ in GEOMETRY, so the same document
 *   has to be rendered again with the new preset. That is the host's call, not this function's: a
 *   renderer cannot replace the picture it was handed without deciding what happens to a clock that
 *   is mid-verb, and deciding that silently is the worse half of the bargain.
 * - `"unknown"` — nothing was written either, and the id is not one this renderer draws.
 *
 * One object rather than §5's three-member union of identical shapes: with the same two fields on
 * every arm, a discriminated union buys no narrowing, only three places to edit.
 */
export type RestyleMode = "variables" | "rerender" | "unknown";

export interface RestyleOutcome {
  mode: RestyleMode;
  /** The preset now in force, or — for `"rerender"` and `"unknown"` — the one that was asked for. */
  preset: string;
}

/**
 * Rewrites only the root's custom properties — the zero-rebuild half of E4, when it is enough.
 *
 * It stopped being enough in slice 2c. A sketch preset's wobble is baked into every `d` attribute
 * rough generated (`renderers/rough.ts`), and `RoughStyle` is what rough was given, so `flat_vector`
 * → `doodle` cannot be a variable write: the board would keep its straight edges and the return value
 * would say it had changed look. `"variables"` therefore requires **both sides** to be flat, and
 * sketch → sketch is a re-render too, because D5 requires those three presets to differ in path data
 * rather than only in weight — which is exactly what `renderers/rough.test.ts` asserts.
 */
export function restyle(root: SVGSVGElement, presetId: string, floorUnits: number): RestyleOutcome {
  const { preset, fellBack } = presetFor(presetId);
  if (fellBack) return { mode: "unknown", preset: presetId };
  // An unreadable `--preset` is treated as a re-render rather than guessed at: re-rendering is
  // always CORRECT and only ever slower, while a wrong `"variables"` leaves hand-drawn geometry on
  // screen claiming to be a flat style.
  const current = presetFor(root.style.getPropertyValue("--preset"));
  if (current.fellBack || current.preset.sketch !== null || preset.sketch !== null) {
    return { mode: "rerender", preset: preset.id };
  }
  setVar(root, "--preset", preset.id);
  setVar(root, "--stroke-w", units(preset.strokeUnits));
  setVar(root, "--label-size", units(Math.max(preset.labelFontUnits, floorUnits)));
  return { mode: "variables", preset: preset.id };
}
