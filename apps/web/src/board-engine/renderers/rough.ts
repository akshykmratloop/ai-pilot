/**
 * RS: the same `SceneNode` geometry, drawn as if by hand.
 *
 * **rough.js enters through its GENERATOR and nothing else.** `rough.svg(root)` returns a facade
 * whose methods create their own `<g>` and `<path>` elements and set literal `stroke`, `fill` and
 * `stroke-width` on them, and two rules in this engine forbid that: `dom.ts` is the only DOM surface
 * and its whitelist would be guarding our elements while a library made others beside them; and a
 * baked `stroke="#F4F1E8"` would defeat the zero-call restyle that §4 promises, which works only
 * because every colour and weight on the board is a `var(…)`. So the generator produces op sets with
 * no DOM at all, `opsToPath` serialises each to path data, and `svg.ts` puts that on an element it
 * created and strokes it in the preset's palette.
 *
 * Context7: /rough-stuff/rough (RoughGenerator, opsToPath, options units, seed). Four things from
 * that lookup are load-bearing here and were each measured before this file existed:
 *
 * - **`maxRandomnessOffset` is in USER UNITS and defaults to 2.** Every published rough example is a
 *   few hundred pixels wide; this canvas is 160 units across (§3.1), so the default would displace
 *   every vertex by 1.25 % of the board — on shapes whose radius is often 6 units. `RoughStyle`
 *   therefore carries it, per preset, in scene units.
 * - **`seed: 0` means `Math.random()`**, and a curve's overlay stroke uses `seed + 1`, so the seed is
 *   derived from the node and bounded at `2**31 - 2`.
 * - **`stroke: 'none'` suppresses the outline op set entirely**, so it is never passed: `stroke` is
 *   left at its default and never read back, because the colour is written by `dom.ts`.
 * - **No `fill` means exactly one `path` op set**, which is what keeps one node one `<path>`.
 *
 * `bin/**` is ESM with extensionless relative imports, so it resolves under esbuild and Vite and NOT
 * under plain `node` — fine for every path that ships (the build and the tests are both bundled),
 * worth knowing before writing a script that imports it directly.
 */

import { RoughGenerator } from "roughjs/bin/generator";
import type { Drawable, OpSet, Options } from "roughjs/bin/core";
import { createSvg, setAttr } from "../dom";
import { geometryOf, type Point } from "../geometry";
import type { RoughStyle } from "../presets/types";
import type { SceneNode } from "../sceneGraph";
import type { RenderContext } from "./labels";

/** `opsToPath`'s rounding. Two decimals on a 160-unit canvas is sub-pixel and halves the bytes. */
const DECIMALS = 2;

/** `seed` is 1..2**31-1 and a curve's overlay pass uses `seed + 1`, so stop one short. */
const SEED_MAX = 2 ** 31 - 2;

/**
 * Lazy, because the engine must LOAD with no DOM (`bundle.test.ts` evaluates it in a bare VM).
 *
 * One instance for the whole document is correct: every per-node difference travels in `options`,
 * and the generator holds no state between calls.
 */
let shared: RoughGenerator | null = null;
function generator(): RoughGenerator {
  shared ??= new RoughGenerator();
  return shared;
}

/**
 * The same node sketches the same way every time, and that is a requirement rather than a nicety.
 *
 * `newSeed()` is a random source and `seed: 0` falls back to `Math.random()`. With either, a
 * re-render would jitter the whole picture, a repair that redraws one node would move it, and no
 * test could assert a `d` attribute twice. FNV-1a over the id, mixed with the line so two nodes that
 * share an id-less fallback handle still differ.
 */
export function seedOf(id: string, line: number): number {
  let hash = (2166136261 ^ line) >>> 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash ^ id.charCodeAt(index)) >>> 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return (hash % SEED_MAX) + 1;
}

function optionsFor(style: RoughStyle, seed: number): Options {
  return {
    roughness: style.roughness,
    bowing: style.bowing,
    maxRandomnessOffset: style.maxOffsetUnits,
    // Keeps segment END POINTS exactly where the document put them. Four other things read those
    // coordinates — `anchorOn` pushes an arrow to a shape's border, `centreOf` gives every transform
    // verb its origin, `shapeLabel` centres a label, and R1–R3 audit positions — so a vertex that
    // wandered 0.8 units would leave an arrow tip floating off its box, reported as a model error.
    preserveVertices: true,
    seed,
  };
}

function pointsOf(geometry: { points: readonly Point[] }): [number, number][] {
  return geometry.points.map((point) => [point.x, point.y]);
}

/** One rough drawable for the commands RS sketches, or null for everything else (see `svg.ts`). */
function drawableFor(node: SceneNode, options: Options): Drawable | null {
  const gen = generator();
  const geometry = geometryOf(node.command, node.numbers);
  if (node.command === "box" && geometry?.kind === "rect") {
    // `Math.abs`, matching `svg.ts`'s `rect()` exactly, so a negative size draws the same shape in
    // both renderers rather than vanishing in one of them.
    return gen.rectangle(
      geometry.x,
      geometry.y,
      Math.abs(geometry.w),
      Math.abs(geometry.h),
      options,
    );
  }
  if ((node.command === "circ" || node.command === "ell") && geometry?.kind === "ellipse") {
    // rough takes width and height where `geometry.ts` gives radii.
    const width = Math.abs(geometry.rx) * 2;
    const height = Math.abs(geometry.ry) * 2;
    return gen.ellipse(geometry.cx, geometry.cy, width, height, options);
  }
  if (node.command === "line" && geometry?.kind === "points") {
    // A `line` is R2's `<polyline>`, so it may carry more than two points.
    return gen.linearPath(pointsOf(geometry), options);
  }
  if (node.command === "poly" && geometry?.kind === "points") {
    return gen.polygon(pointsOf(geometry), options);
  }
  if (node.command === "path") {
    const data = node.strings[0];
    return data === undefined || data === "" ? null : gen.path(data, options);
  }
  return null;
}

/** Each op set becomes one `<path>`, in the order rough returned them (its own documented rule). */
function elementsFor(doc: Document, sets: readonly OpSet[]): SVGElement[] {
  const marks: SVGElement[] = [];
  for (const set of sets) {
    const data = generator().opsToPath(set, DECIMALS);
    if (data === "") continue;
    const element = createSvg(doc, "path");
    setAttr(element, "d", data);
    marks.push(element);
  }
  return marks;
}

/**
 * Sketches a drawable, or reports why it could not and lets the caller draw flat.
 *
 * **The guard is the difference between one flat shape and a blank board.** rough's own path parser
 * throws on input this engine legitimately accepts — `M0 0 a5 5 0 0110 10` is the arc flag shorthand
 * every browser renders and `path-data-parser` 0.1.0 does not implement — and a throw inside
 * `render()` reaches `frame/client.ts`'s catch as a whole-scene `render_error`. So it is caught per
 * node, filed as a `Repair` (the line DID execute and the shape IS on the board, so it is not a
 * skip), and the node falls back to R2's geometry.
 */
function sketch(
  ctx: RenderContext,
  node: SceneNode,
  build: () => Drawable | null,
): SVGElement[] | null {
  const style = ctx.preset.sketch;
  if (style === null) return null;
  try {
    const drawable = build();
    if (drawable === null) return null;
    const marks = elementsFor(ctx.doc, drawable.sets);
    return marks.length > 0 ? marks : null;
  } catch (error) {
    ctx.repairs.push({
      line: node.line,
      kind: "unsketched",
      detail: `drawn flat: ${error instanceof Error ? error.name : "sketch_failed"}`,
    });
    return null;
  }
}

/** The sketched marks for a node, or null when this preset or this command does not sketch. */
export function sketchMarks(ctx: RenderContext, node: SceneNode): SVGElement[] | null {
  const style = ctx.preset.sketch;
  if (style === null) return null;
  const options = optionsFor(style, seedOf(node.id, node.line));
  return sketch(ctx, node, () => drawableFor(node, options));
}

/**
 * An arrow's SHAFT, which has no `SceneNode` geometry of its own.
 *
 * Its head stays flat: a filled triangle about 2.5 units across reads as a smudge when sketched, and
 * it is the one deliberately filled element on the board, so the no-fill rule has nothing to offer it.
 */
export function sketchSegment(
  ctx: RenderContext,
  node: SceneNode,
  from: Point,
  to: Point,
): SVGElement[] | null {
  const style = ctx.preset.sketch;
  if (style === null) return null;
  const options = optionsFor(style, seedOf(node.id, node.line));
  return sketch(ctx, node, () => generator().line(from.x, from.y, to.x, to.y, options));
}
