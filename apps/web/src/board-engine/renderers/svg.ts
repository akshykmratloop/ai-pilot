/**
 * R2: one `SceneNode` to the SVG elements that draw it.
 *
 * Shapes are STROKED and never filled. The board is a blackboard, so a shape is chalk drawn on it,
 * and a filled rectangle would hide whatever sits behind it — §3.1's rule that declaration order
 * decides what is in front only means something if what is in front is see-through.
 *
 * Everything a preset can change is a custom property on the ROOT, never an attribute here: that is
 * what makes a look-level restyle a handful of writes rather than a walk over every element
 * (§2.3, E4). So `stroke-width`, `font-family` and a sizeless label's `font-size` are all `var(…)`.
 *
 * The `<text>` half lives in `labels.ts`, which also owns R4's floor.
 */

import { createSvg, setAttr } from "../dom";
import { centreOf, geometryOf, headPoints, round, type Point } from "../geometry";
import { sketchMarks, sketchSegment } from "./rough";
import type { SceneNode } from "../sceneGraph";
import {
  arrowLabel,
  colourOf,
  floored,
  freeText,
  shapeLabel,
  text,
  type RenderContext,
} from "./labels";
import { STENCIL_PATHS } from "./stencils";

export type { RenderContext } from "./labels";

/** An icon with no size of its own. §3.1's examples always give one, so this is the safety net. */
const ICON_DEFAULT_UNITS = 8;

const DRAWN = ["box", "ell", "circ", "line", "poly", "path", "txt", "ico", "arr"];

/** Chalk on slate: stroked, never filled, at the preset's weight. */
function stroke(element: SVGElement, colour: string): void {
  setAttr(element, "fill", "none");
  setAttr(element, "stroke", colour);
  setAttr(element, "stroke-width", "var(--stroke-w)");
  setAttr(element, "stroke-linecap", "round");
  setAttr(element, "stroke-linejoin", "round");
}

function rect(ctx: RenderContext, node: SceneNode, colour: string): SVGElement {
  const [x = 0, y = 0, w = 0, h = 0] = node.numbers;
  const element = createSvg(ctx.doc, "rect");
  setAttr(element, "x", round(x));
  setAttr(element, "y", round(y));
  setAttr(element, "width", round(Math.abs(w)));
  setAttr(element, "height", round(Math.abs(h)));
  stroke(element, colour);
  return element;
}

function ellipse(ctx: RenderContext, node: SceneNode, colour: string): SVGElement | null {
  const geometry = geometryOf(node.command, node.numbers);
  if (geometry === null || geometry.kind !== "ellipse") return null;
  const element = createSvg(ctx.doc, "ellipse");
  setAttr(element, "cx", round(geometry.cx));
  setAttr(element, "cy", round(geometry.cy));
  setAttr(element, "rx", round(Math.abs(geometry.rx)));
  setAttr(element, "ry", round(Math.abs(geometry.ry)));
  stroke(element, colour);
  return element;
}

function polyline(ctx: RenderContext, node: SceneNode, colour: string): SVGElement | null {
  const geometry = geometryOf(node.command, node.numbers);
  if (geometry === null || geometry.kind !== "points") return null;
  const element = createSvg(ctx.doc, node.command === "line" ? "polyline" : "polygon");
  setAttr(element, "points", geometry.points.map((p) => `${round(p.x)},${round(p.y)}`).join(" "));
  stroke(element, colour);
  return element;
}

function freePath(ctx: RenderContext, node: SceneNode, colour: string): SVGElement | null {
  const data = node.strings[0];
  if (data === undefined || data === "") return null;
  const element = createSvg(ctx.doc, "path");
  setAttr(element, "d", data);
  stroke(element, colour);
  return element;
}

/**
 * An `ico` is one of the thirteen stencils or a single emoji grapheme (G13).
 *
 * A stencil is path data in a unit box placed with `translate … scale`, so one `ico` stays ONE
 * element however many subpaths the drawing needs — which keeps §3.1's object cap meaning the same
 * thing for a sun as for a circle.
 */
function icon(ctx: RenderContext, node: SceneNode, colour: string): SVGElement | null {
  if (node.glyph === null) return null;
  const [x = 0, y = 0, size] = node.numbers;
  const scale = floored(ctx, size ?? ICON_DEFAULT_UNITS, node.line, "icon size");
  const stencil = STENCIL_PATHS.get(node.glyph);
  if (stencil === undefined) {
    const at = { x, y };
    return text(ctx, node.glyph, colour, {
      at,
      anchor: "middle",
      baseline: "central",
      size: scale,
    });
  }
  const element = createSvg(ctx.doc, "path");
  setAttr(element, "d", stencil);
  setAttr(element, "transform", `translate(${round(x)} ${round(y)}) scale(${round(scale)})`);
  stroke(element, colour);
  unscaleStroke(element, round(scale));
  return element;
}

/**
 * Undoes what the stencil's own `scale()` does to its stroke — a K4 defect, found by looking.
 *
 * SVG `transform` scales the STROKE as well as the geometry, and a stencil is path data in a unit
 * box placed with `scale(size)`. So `ico leaf 80 58 leaf 40` painted its 0.5-unit outline at **20
 * units wide**, and §3.1's own worked scene rendered its leaf as a solid cream egg rather than a
 * leaf. It had been that way since stencils landed; nothing caught it because every test asserted
 * the attribute (`"var(--stroke-w)"`, correct) and never the painted width, and the flat presets'
 * thin 0.5 made it look like deliberate art. Slice 2c's calibration screenshots are what exposed
 * it, because `doodle`'s 0.9 at the same `scale(40)` is 36 units and the shape disappears entirely.
 *
 * `calc()` rather than a literal, because the weight must still track the preset variable or the
 * zero-call restyle (E4, §2.3's "< 50 ms, 0 calls") would stop reaching stencils. D0 already proved
 * in a real browser that `var()` resolves inside an SVG presentation attribute;
 * `e2e/board.spec.ts` proves the same for this division, by comparing the COMPUTED width against
 * the preset's own number rather than reading the attribute back.
 *
 * `vector-effect="non-scaling-stroke"` is the other way and is wrong here: it pins the stroke to
 * viewport pixels, so the outline would stop growing when the board is zoomed (F3) while every
 * other mark kept scaling.
 */
function unscaleStroke(element: SVGElement, scale: number): void {
  // A zero scale collapses the icon to nothing anyway; what matters is not emitting a division by
  // zero, because the whole declaration would be dropped and the stroke would fall back to 1 user
  // unit — the blob this function exists to remove.
  if (scale <= 0) return;
  setAttr(element, "stroke-width", `calc(var(--stroke-w) / ${scale})`);
}

/**
 * What one node drew, with its two parts told apart.
 *
 * A transform or opacity verb moves the whole node, so it writes to `marks` AND `label`; `type`
 * reveals text, so it writes to `label` alone. An array of siblings cannot express that difference,
 * and guessing the label by position ("the last one, if the node has a label string") would be a
 * silent mis-target on any node whose label failed to build. Appended marks-then-label, which is the
 * order the flat arrays already produced, so the DOM and its z-order are byte-identical.
 */
export interface DrawnNode {
  marks: readonly SVGElement[];
  label: SVGElement | null;
}

function wrap(marks: readonly SVGElement[] | SVGElement | null): DrawnNode | null {
  if (marks === null) return null;
  const list = Array.isArray(marks) ? marks : [marks as SVGElement];
  return list.length === 0 ? null : { marks: list, label: null };
}

function withLabel(
  ctx: RenderContext,
  node: SceneNode,
  marks: readonly SVGElement[] | SVGElement | null,
): DrawnNode | null {
  const drawn = wrap(marks);
  if (drawn === null) return null;
  const geometry = geometryOf(node.command, node.numbers);
  const label = geometry === null ? null : shapeLabel(ctx, node, centreOf(geometry));
  return { marks: drawn.marks, label };
}

/**
 * A sketch preset's version of this shape, already stroked, or null to draw it flat.
 *
 * Tried FIRST and falling through on null, which is how every exclusion stays honest: a stencil
 * `ico` is path data in a unit box placed with `scale(40)`, so sketching it would multiply the
 * wobble forty-fold; text is text; and an arrowhead sketched is a smudge. Each of those simply has
 * no sketch branch, so it draws flat in a sketch preset — asserted, not assumed.
 */
function sketched(ctx: RenderContext, node: SceneNode, colour: string): SVGElement[] | null {
  const marks = sketchMarks(ctx, node);
  if (marks === null) return null;
  for (const mark of marks) stroke(mark, colour);
  return marks;
}

/** Every command R2 draws except `arr`, which needs the whole document's geometry first. */
export function drawShape(ctx: RenderContext, node: SceneNode): DrawnNode | null {
  const colour = colourOf(ctx, node);
  const hand = sketched(ctx, node, colour);
  switch (node.command) {
    case "box":
      return withLabel(ctx, node, hand ?? rect(ctx, node, colour));
    case "ell":
    case "circ":
      return withLabel(ctx, node, hand ?? ellipse(ctx, node, colour));
    case "line":
    case "poly":
      return wrap(hand ?? polyline(ctx, node, colour));
    case "path":
      return wrap(hand ?? freePath(ctx, node, colour));
    case "txt":
      return wrap(freeText(ctx, node));
    case "ico":
      return wrap(icon(ctx, node, colour));
    default:
      return null;
  }
}

/** The flat shaft: one `<line>`, which a sketch preset replaces with rough's wobbling path. */
function straightShaft(ctx: RenderContext, from: Point, to: Point): SVGElement {
  const shaft = createSvg(ctx.doc, "line");
  setAttr(shaft, "x1", round(from.x));
  setAttr(shaft, "y1", round(from.y));
  setAttr(shaft, "x2", round(to.x));
  setAttr(shaft, "y2", round(to.y));
  return shaft;
}

/**
 * `arr`: a shaft between two resolved points, a solid head at the far end, and an optional label.
 *
 * The endpoints arrive already resolved, because G12 lets an arrow name a target declared later in
 * the document — so they cannot be read from the DOM here. See `geometry.ts`.
 */
export function drawArrow(ctx: RenderContext, node: SceneNode, ends: [Point, Point]): DrawnNode {
  const colour = colourOf(ctx, node);
  const [from, to] = ends;
  const shaft = sketchSegment(ctx, node, from, to) ?? [straightShaft(ctx, from, to)];
  for (const mark of shaft) stroke(mark, colour);

  // Filled, unlike every other shape: an outlined arrowhead at 2 units reads as a smudge.
  const tip = createSvg(ctx.doc, "polygon");
  setAttr(tip, "points", headPoints(to, from, ctx.preset.labelFontUnits));
  setAttr(tip, "fill", colour);
  setAttr(tip, "stroke", colour);
  setAttr(tip, "stroke-width", "var(--stroke-w)");

  // All of them are marks: an arrow is its shaft and its head, and a verb must move them together.
  return { marks: [...shaft, tip], label: arrowLabel(ctx, node, from, to) };
}

/** Which commands this renderer draws at all — `render.ts` reports the rest. */
export function drawsCommand(command: string): boolean {
  return DRAWN.includes(command);
}
