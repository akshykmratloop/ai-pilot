/**
 * What a command's numbers MEAN, and where an arrow touches the shape it points at.
 *
 * Two things live here, both pure arithmetic over the parsed document and neither touching the DOM.
 * That is not tidiness: jsdom implements neither `getCTM` nor `getBBox` (measured in this repo), so
 * anything that needed a rendered element to answer would be untestable until slice 3's real frame.
 * Reading geometry from the document also settles G12's forward references — `arr l1 sun leaf` may
 * legally precede `ico leaf`, so at the moment the arrow is built the element does not exist.
 *
 * **Decision G18, which §3.1 leaves open and the renderer cannot avoid taking.** §3.1 fixes the
 * canvas origin at top-left and then never says whether a shape's `x y` is its corner or its centre.
 * D9's edge anchoring, R1's "inside the viewBox" in task 1.11, and the model's own placement all
 * read the same number, so:
 *
 * | Command      | `x y` means                    |
 * | ------------ | ------------------------------ |
 * | `box`        | top-left corner, `w h` extent  |
 * | `ell`        | top-left of the bounding box   |
 * | `circ`       | centre, third number the radius|
 * | `txt`, `ico` | the anchor point               |
 *
 * `box` maps straight onto `<rect x y width height>`, SVG's own convention, so there is no
 * arithmetic to get backwards; `ell` follows `box` rather than `circ` because what matters is two
 * shapes placed side by side by a model agreeing with each other. **Binding on slice 4:**
 * `prompts/scene.ts` must state this table, the way G3's id pattern is owed to the prompt.
 */

import { BOUNDS } from "./sceneGraph";

export interface Point {
  x: number;
  y: number;
}

export type Geometry =
  | { kind: "rect"; x: number; y: number; w: number; h: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { kind: "points"; points: readonly Point[] }
  | { kind: "point"; x: number; y: number };

/** Where an arrow goes when it cannot find what it was aimed at. */
export const CANVAS_CENTRE: Point = {
  x: BOUNDS.canvasWidth / 2,
  y: BOUNDS.canvasHeight / 2,
};

function pairsOf(numbers: readonly number[]): Point[] {
  const points: Point[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    points.push({ x: numbers[index] as number, y: numbers[index + 1] as number });
  }
  return points;
}

/**
 * The geometry a command declares, or null when it declares none a renderer can anchor to.
 *
 * `path` is the interesting null: `commandTable.ts` gives it `[S, C]`, so its `numbers` are empty and
 * its geometry lives inside the `d` string. Finding an anchor there means writing a path parser this
 * slice does not need, so an arrow aimed at a `path` is reported rather than quietly centred.
 */
export function geometryOf(command: string, numbers: readonly number[]): Geometry | null {
  const [a = 0, b = 0, c = 0, d = 0] = numbers;
  switch (command) {
    case "box":
      return { kind: "rect", x: a, y: b, w: c, h: d };
    case "ell":
      return { kind: "ellipse", cx: a + c / 2, cy: b + d / 2, rx: c / 2, ry: d / 2 };
    case "circ":
      return { kind: "ellipse", cx: a, cy: b, rx: c, ry: c };
    case "txt":
    case "ico":
    case "lbl":
      return { kind: "point", x: a, y: b };
    case "line":
    case "poly":
      return numbers.length >= 4 ? { kind: "points", points: pairsOf(numbers) } : null;
    default:
      return null;
  }
}

export function centreOf(geometry: Geometry): Point {
  switch (geometry.kind) {
    case "rect":
      return { x: geometry.x + geometry.w / 2, y: geometry.y + geometry.h / 2 };
    case "ellipse":
      return { x: geometry.cx, y: geometry.cy };
    case "point":
      return { x: geometry.x, y: geometry.y };
    case "points":
      return centroidOf(geometry.points);
  }
}

/**
 * A `line` and a `poly` have no centre, so an arrow aims at the centroid of their declared points —
 * the only choice that does not arbitrarily favour one end over the other.
 */
function centroidOf(points: readonly Point[]): Point {
  if (points.length === 0) return CANVAS_CENTRE;
  const sum = points.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }));
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function rectBorder(geometry: Extract<Geometry, { kind: "rect" }>, toward: Point): Point {
  const centre = centreOf(geometry);
  const dx = toward.x - centre.x;
  const dy = toward.y - centre.y;
  if (dx === 0 && dy === 0) return centre;
  const half = { x: Math.abs(geometry.w / 2), y: Math.abs(geometry.h / 2) };
  const scale = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : half.x / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : half.y / Math.abs(dy),
  );
  return { x: centre.x + dx * scale, y: centre.y + dy * scale };
}

/**
 * The exact ray–ellipse intersection, not the angle approximation.
 *
 * Taking the ray's angle θ and returning `(cx + rx·cosθ, cy + ry·sinθ)` lands on the ellipse but NOT
 * where the ray crosses it, which on a flat `ell` is visibly off. Solving for the scale directly
 * costs the same and is right: `(t·dx/rx)² + (t·dy/ry)² = 1`.
 */
function ellipseBorder(geometry: Extract<Geometry, { kind: "ellipse" }>, toward: Point): Point {
  const dx = toward.x - geometry.cx;
  const dy = toward.y - geometry.cy;
  const rx = Math.abs(geometry.rx);
  const ry = Math.abs(geometry.ry);
  if ((dx === 0 && dy === 0) || rx === 0 || ry === 0) return centreOf(geometry);
  const scale = 1 / Math.hypot(dx / rx, dy / ry);
  return { x: geometry.cx + dx * scale, y: geometry.cy + dy * scale };
}

/**
 * Where an arrow meets this shape, coming from `toward` — §3.1's "border auto-anchor".
 *
 * Centre-to-centre would put both ends of every arrow underneath the shapes it joins, which is the
 * picture the model asked for minus the part that carries the meaning.
 */
export function anchorOn(geometry: Geometry, toward: Point): Point {
  switch (geometry.kind) {
    case "rect":
      return rectBorder(geometry, toward);
    case "ellipse":
      return ellipseBorder(geometry, toward);
    case "point":
    case "points":
      return centreOf(geometry);
  }
}

/**
 * The three points of an arrowhead at `tip`, approached from `from`, as a `points` attribute.
 *
 * A polygon rather than an SVG `<marker>`, which would need `id`, `refX` and `orient` — none on
 * `dom.ts`'s whitelist, and an `id` is exactly what D5 refuses to write from model-chosen names. A
 * polygon in scene units also scales with the viewBox, which a marker does not do for free.
 */
export function headPoints(tip: Point, from: Point, size: number): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return `${tip.x},${tip.y}`;
  const unit = { x: dx / length, y: dy / length };
  const base = { x: tip.x - unit.x * size, y: tip.y - unit.y * size };
  const wing = { x: (-unit.y * size) / 2, y: (unit.x * size) / 2 };
  return [
    `${round(tip.x)},${round(tip.y)}`,
    `${round(base.x + wing.x)},${round(base.y + wing.y)}`,
    `${round(base.x - wing.x)},${round(base.y - wing.y)}`,
  ].join(" ");
}

/** Three decimals: enough for a 160-unit canvas, and it keeps the attribute readable in a test. */
export function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * A stroke's length in scene units, estimated from DECLARED geometry.
 *
 * `draw` reveals a stroke by animating `stroke-dashoffset` against a dash array, so it needs to know
 * how long the stroke is. A real browser answers with `getTotalLength()`; this repo's jsdom does not
 * implement it, and slice 2 already established that the engine cannot depend on measurement. So the
 * estimate is the fallback, and it only has to be close: a dash array a few percent long reveals a
 * shape slightly early, which no student can see.
 *
 * `point` returns null on purpose. A stencil `ico` is path data in a unit box and a single emoji is
 * filled text — neither has a perimeter derivable from the two numbers the scene declared, so `draw`
 * degrades to `fade` rather than guessing.
 */
export function perimeterOf(geometry: Geometry | null): number | null {
  if (geometry === null) return null;
  switch (geometry.kind) {
    case "rect":
      return 2 * (Math.abs(geometry.w) + Math.abs(geometry.h));
    case "ellipse": {
      // Ramanujan's approximation: within 0.05% over the range a board ever draws.
      const a = Math.abs(geometry.rx);
      const b = Math.abs(geometry.ry);
      return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    }
    case "points": {
      const { points } = geometry;
      let total = 0;
      for (let i = 1; i < points.length; i += 1) {
        const from = points[i - 1];
        const to = points[i];
        if (from === undefined || to === undefined) continue;
        total += Math.hypot(to.x - from.x, to.y - from.y);
      }
      return total;
    }
    default:
      return null;
  }
}
