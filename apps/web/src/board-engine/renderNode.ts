/**
 * How one drawn node becomes an ADDRESSABLE node — what a verb gets a handle on.
 *
 * Split from `render.ts` at the 200-line cap, which the plan expected: `render.ts` owns walking the
 * document and this owns turning one walked entry into something the tween core can move. The three
 * inputs below are all computed during rendering and were all thrown away before slice 2b.
 */

import { centreOf, geometryOf, perimeterOf, type Geometry, type Point } from "./geometry";
import type { DrawnNode } from "./renderers/svg";
import type { SceneNode, SceneVerb } from "./sceneGraph";

/**
 * What a verb addresses.
 *
 * `dom.ts` keeps `id` off the attribute whitelist and says elements "are tracked in a `Map` the
 * renderer owns instead". This is that Map's value; until slice 2b it did not exist.
 */
export interface RenderedNode {
  marks: readonly SVGElement[];
  label: SVGElement | null;
  /**
   * The placement transform already on the marks, which a verb transform must COMPOSE with.
   *
   * `renderers/svg.ts` gives every stencil `ico` a `translate(x y) scale(s)`. A verb that simply
   * wrote `transform` would erase that placement — and §3.1's first worked scene animates exactly
   * one node, an `ico`. Read back off the element rather than threaded through every renderer,
   * because the attribute IS the fact and a second copy could disagree with it.
   */
  baseTransform: string | null;
  /**
   * The rotation and scaling origin, from DECLARED geometry.
   *
   * SVG `transform` has no origin of its own, so `spin`/`pulse`/`pop`/`shake` would otherwise work
   * about the viewBox corner. It cannot be measured: this repo's jsdom has neither `getBBox` nor
   * `getCTM` (`geometry.ts:5`), and `arr` resolves its ends before any element exists (G12).
   */
  centre: Point | null;
  /**
   * The stroke's length, for `draw`'s dash reveal: measured by the host where it can, else estimated
   * from declared geometry, else null.
   *
   * `draw` degrades to `fade` on null rather than guessing. A stencil `ico` is path data in a unit
   * box and a `txt` mark is filled rather than stroked, so a dash offset on either is a no-op that
   * would leave the node invisible for the whole animation — worse than no reveal at all.
   */
  length: number | null;
}

/** A verb whose target drew, ready for the clock. */
export interface ResolvedVerb {
  verb: SceneVerb;
  target: RenderedNode;
  /** `orbit`'s centre node, when it named one that drew. */
  about: RenderedNode | null;
}

/**
 * A stroke's length: the host's own measurement where it exists, else the declared estimate.
 *
 * `getTotalLength` is standard on `SVGGeometryElement`, so Chromium answers for every mark this
 * renderer makes — including a stencil `ico`, whose perimeter the estimate cannot derive. jsdom
 * implements none of it, which is why the estimate exists and why the type is nullable.
 */
function lengthOf(mark: SVGElement | undefined, geometry: Geometry | null): number | null {
  const measurable = mark as { getTotalLength?: () => number } | undefined;
  if (typeof measurable?.getTotalLength === "function") {
    const measured = measurable.getTotalLength();
    if (Number.isFinite(measured) && measured > 0) return measured;
  }
  return perimeterOf(geometry);
}

/** Builds the addressable node from what the renderer produced plus what the document declared. */
export function renderedNode(
  node: SceneNode,
  drawn: DrawnNode,
  centre: Point | null,
): RenderedNode {
  // `txt` draws its text AS the mark, and filled text has no stroke for a dash offset to reveal.
  const strokeable = node.command !== "txt";
  const geometry = strokeable ? geometryOf(node.command, node.numbers) : null;
  return {
    marks: drawn.marks,
    label: drawn.label,
    baseTransform: drawn.marks[0]?.getAttribute("transform") ?? null,
    centre,
    length: strokeable ? lengthOf(drawn.marks[0], geometry) : null,
  };
}

/** A node's rotation origin, for everything except `arr` — whose ends the caller already resolved. */
export function declaredCentre(
  node: SceneNode,
  table: ReadonlyMap<string, Geometry>,
): Point | null {
  const geometry = table.get(node.id);
  return geometry === undefined ? null : centreOf(geometry);
}
