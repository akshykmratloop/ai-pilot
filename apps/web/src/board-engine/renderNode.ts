/**
 * How one drawn node becomes an ADDRESSABLE node — what a verb gets a handle on.
 *
 * Split from `render.ts` at the 200-line cap, which the plan expected: `render.ts` owns walking the
 * document and this owns turning one walked entry into something the tween core can move. The three
 * inputs below are all computed during rendering and were all thrown away before slice 2b.
 */

import { centreOf, geometryOf, perimeterOf, type Geometry, type Point } from "./geometry";
// `Geometry` stays imported for `declaredCentre`'s table parameter.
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
   * The stroke's length for `draw`'s dash reveal, ESTIMATED from declared geometry, or null.
   *
   * Never measured here, and the reason is a measured browser fact rather than a preference:
   * `getTotalLength()` throws `InvalidStateError: This element is non-rendered element` in Chromium
   * for anything not in a rendered tree, and at this moment nothing is — `render()` builds the whole
   * `<svg>` before the frame appends it. An earlier version of this file called it anyway, and since
   * jsdom implements none of it, **every unit test passed while every real board was blank.** The
   * host measurement now happens in `tween/verbs.ts`, at tick time, where the element is attached.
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

/** Builds the addressable node from what the renderer produced plus what the document declared. */
export function renderedNode(
  node: SceneNode,
  drawn: DrawnNode,
  centre: Point | null,
): RenderedNode {
  // `txt` draws its text AS the mark, and filled text has no stroke for a dash offset to reveal.
  const strokeable = node.command !== "txt";
  return {
    marks: drawn.marks,
    label: drawn.label,
    baseTransform: drawn.marks[0]?.getAttribute("transform") ?? null,
    centre,
    length: strokeable ? perimeterOf(geometryOf(node.command, node.numbers)) : null,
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
