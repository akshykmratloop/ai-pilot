/**
 * Every `<text>` element the board draws, and R4's font floor applied to all of them.
 *
 * Split from `svg.ts` for the 200-line cap, and this is the seam that leaves both halves coherent:
 * the shapes are geometry, these are words, and the floor belongs with the words.
 *
 * The floor is here rather than in the audit because most board text has NO SIZE to check.
 * `commandTable.ts` gives `box` and `ell` the slots `[N,N,N,N,S,C]`, `circ` `[N,N,N,S,C]` and `arr`
 * `["anchor","anchor",S,C]` — a label string and no size slot at all. In §3.1's own plants scene that
 * is four of the five pieces of text, so a floor written only for `txt` and `ico` would leave K4 —
 * the owner's 6-7 px text — untouched for the common case.
 */

import { createSvg, setAttr, setText, units } from "../dom";
import { round, type Point } from "../geometry";
import { colourFor, defaultColour } from "../palette";
import type { BoardPreset } from "../presets/types";
import type { Repair, SceneNode } from "../sceneGraph";

export interface RenderContext {
  doc: Document;
  preset: BoardPreset;
  /**
   * R4's floor in SCENE UNITS, derived by the caller from `fontFloorPx(level, lang)`.
   *
   * An option rather than a constant, because `visual-runtime/audit.ts:69-72` owns the 14 / 18 / +2
   * numbers and restating them here would give the repo two definitions of one rule and no test that
   * they agree. The caller divides by the frame's pixels-per-unit, so the same document rendered
   * into a narrower frame correctly gets a larger floor in units.
   */
  floorUnits: number;
  repairs: Repair[];
}

export function colourOf(ctx: RenderContext, node: SceneNode): string {
  if (node.color === null) return defaultColour().value;
  const { value, fellBack } = colourFor(node.color, ctx.preset);
  if (fellBack) {
    ctx.repairs.push({
      line: node.line,
      kind: "clamped",
      detail: `colour "${node.color}" is not in the palette; drew it in chalk`,
    });
  }
  return value;
}

/**
 * Applies the floor to a size the model chose, reporting when it had to move.
 *
 * Raised, never skipped: a too-small label is still the right label.
 */
export function floored(ctx: RenderContext, requested: number, line: number, what: string): number {
  if (requested >= ctx.floorUnits) return requested;
  ctx.repairs.push({
    line,
    kind: "clamped",
    detail: `${what} ${requested} is below the ${ctx.floorUnits}-unit floor; raised it`,
  });
  return ctx.floorUnits;
}

export interface TextOptions {
  at: Point;
  anchor: "start" | "middle";
  baseline: "auto" | "central";
  /** Scene units, or null to read the preset's label size from the root variable. */
  size: number | null;
}

export function text(
  ctx: RenderContext,
  value: string,
  colour: string,
  options: TextOptions,
): SVGElement {
  const element = createSvg(ctx.doc, "text");
  setAttr(element, "x", round(options.at.x));
  setAttr(element, "y", round(options.at.y));
  setAttr(element, "fill", colour);
  setAttr(element, "font-family", "var(--board-font)");
  // A sizeless label reads the root variable, so a restyle repaints it without the element being
  // touched; a size the model chose is a literal, because a restyle must not silently resize it.
  setAttr(element, "font-size", options.size === null ? "var(--label-size)" : units(options.size));
  setAttr(element, "text-anchor", options.anchor);
  setAttr(element, "dominant-baseline", options.baseline);
  setText(element, value);
  return element;
}

/** A shape's label sits in the middle of the shape (D10). */
export function shapeLabel(ctx: RenderContext, node: SceneNode, at: Point): SVGElement | null {
  const value = node.strings[0];
  if (value === undefined || value === "") return null;
  return text(ctx, value, colourOf(ctx, node), {
    at,
    anchor: "middle",
    baseline: "central",
    size: null,
  });
}

/** `txt` is free text AT the point the model chose, so it is not centred on it. */
export function freeText(ctx: RenderContext, node: SceneNode): SVGElement | null {
  const value = node.strings[0];
  if (value === undefined || value === "") return null;
  const [x = 0, y = 0, size] = node.numbers;
  return text(ctx, value, colourOf(ctx, node), {
    at: { x, y },
    anchor: "start",
    baseline: "auto",
    size: floored(ctx, size ?? ctx.floorUnits, node.line, "text size"),
  });
}

/**
 * The perpendicular that puts the label ABOVE a left-to-right shaft.
 *
 * `(dy, -dx)` rather than `(-dy, dx)`: §3.1's canvas has y pointing DOWN, so the other rotation sends
 * the label below the arrow — which disagreed with this function's own zero-length fallback, and
 * that disagreement is what gave it away.
 */
function normalOf(from: Point, to: Point, length: number, offset: number): Point {
  return { x: ((to.y - from.y) / length) * offset, y: (-(to.x - from.x) / length) * offset };
}

/** Offset perpendicular to the shaft, so the label does not sit on the line it describes. */
export function arrowLabel(
  ctx: RenderContext,
  node: SceneNode,
  from: Point,
  to: Point,
): SVGElement | null {
  const value = node.strings[0];
  if (value === undefined || value === "") return null;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const offset = ctx.preset.labelFontUnits * 0.75;
  const away = length === 0 ? { x: 0, y: -offset } : normalOf(from, to, length, offset);
  const at = { x: (from.x + to.x) / 2 + away.x, y: (from.y + to.y) / 2 + away.y };
  return text(ctx, value, colourOf(ctx, node), {
    at,
    anchor: "middle",
    baseline: "central",
    size: null,
  });
}
