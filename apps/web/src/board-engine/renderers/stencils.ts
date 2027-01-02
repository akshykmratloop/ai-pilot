/**
 * The thirteen `ico` stencils §3.1 names, as path data.
 *
 * Every stencil is drawn inside the box from -0.5 to 0.5 on both axes, centred on the origin, so the
 * renderer places one with `transform="translate(x y) scale(size)"` and nothing here needs to know
 * where it will sit or how big it will be. Centred rather than corner-based because D10 makes an
 * `ico`'s `x y` its centre, like `circ`.
 *
 * All of it is a compile-time constant in our own source: no model input reaches a `d` attribute
 * through this file. A model may only choose WHICH stencil, and `commandTable.ts` already restricts
 * that to these thirteen names or a single emoji grapheme (G13).
 *
 * Several stencils are one path with several subpaths (a sun is a disc plus rays) rather than several
 * elements, which keeps one `ico` line to one element and so keeps the object caps honest: §3.1
 * counts objects, and a sun that cost eight of the eighty would make the cap mean something
 * different per stencil.
 */

/** A full circle as two arcs, which is the only way to draw one inside a path. */
function circle(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
}

/** Eight rays at 45°, for the sun. The diagonals are the circle's radius times cos 45°. */
const SUN_RAYS = [
  "M 0 -0.5 L 0 -0.33",
  "M 0 0.5 L 0 0.33",
  "M -0.5 0 L -0.33 0",
  "M 0.5 0 L 0.33 0",
  "M -0.354 -0.354 L -0.233 -0.233",
  "M 0.354 -0.354 L 0.233 -0.233",
  "M -0.354 0.354 L -0.233 0.233",
  "M 0.354 0.354 L 0.233 0.233",
].join(" ");

/**
 * The five-pointed star, outer radius 0.48 and inner 0.19, first point at the top.
 *
 * Written out rather than generated: a loop would need trigonometry at module scope for a shape that
 * never changes, and the literal is what a reader can check against a drawing.
 */
const STAR =
  "M 0 -0.48 L 0.112 -0.154 L 0.457 -0.148 L 0.181 0.059 L 0.282 0.388 " +
  "L 0 0.19 L -0.282 0.388 L -0.181 0.059 L -0.457 -0.148 L -0.112 -0.154 Z";

/** Twelve gear teeth as a notched ring, plus the hub. */
const GEAR_TEETH = [
  "M -0.07 -0.5 L 0.07 -0.5 L 0.07 -0.34 L -0.07 -0.34 Z",
  "M -0.07 0.5 L 0.07 0.5 L 0.07 0.34 L -0.07 0.34 Z",
  "M -0.5 -0.07 L -0.5 0.07 L -0.34 0.07 L -0.34 -0.07 Z",
  "M 0.5 -0.07 L 0.5 0.07 L 0.34 0.07 L 0.34 -0.07 Z",
  "M 0.3 -0.4 L 0.4 -0.3 L 0.29 -0.19 L 0.19 -0.29 Z",
  "M -0.3 -0.4 L -0.4 -0.3 L -0.29 -0.19 L -0.19 -0.29 Z",
  "M 0.3 0.4 L 0.4 0.3 L 0.29 0.19 L 0.19 0.29 Z",
  "M -0.3 0.4 L -0.4 0.3 L -0.29 0.19 L -0.19 0.29 Z",
].join(" ");

/**
 * The thirteen stencils, keyed by the names `commandTable.ts` accepts.
 *
 * A `Map`, not an object: the stencil name comes from the model, and an object would answer
 * `constructor` with a function. The parser already restricts the name to this set, so this is the
 * second lock on the same door rather than the only one — but `palette.ts` shipped that exact defect
 * on its first run, so the belt is cheap.
 */
export const STENCIL_PATHS: ReadonlyMap<string, string> = new Map([
  // A disc with eight rays.
  ["sun", `${circle(0, 0, 0.23)} ${SUN_RAYS}`],
  // A pointed oval with a midrib, tip up.
  [
    "leaf",
    "M 0 -0.45 C 0.34 -0.22 0.34 0.24 0 0.45 C -0.34 0.24 -0.34 -0.22 0 -0.45 Z M 0 -0.45 L 0 0.45",
  ],
  // A stem from the soil line with one leaf each side.
  [
    "plant",
    "M 0 0.5 L 0 -0.18 M 0 -0.02 C -0.3 -0.06 -0.4 -0.26 -0.34 -0.42 " +
      "C -0.14 -0.4 -0.04 -0.24 0 -0.02 Z M 0 -0.1 C 0.3 -0.14 0.4 -0.34 0.34 -0.5 " +
      "C 0.14 -0.48 0.04 -0.32 0 -0.1 Z",
  ],
  // A teardrop: a point at the top closing onto a circular belly.
  // The belly sits at y 0.11 with radius 0.35 so the semicircle bottoms out at 0.46, inside the box:
  // an arc's BULGE is geometry the test's endpoint check cannot see, so it is kept correct here.
  [
    "drop",
    "M 0 -0.48 C 0.23 -0.16 0.33 0 0.33 0.11 A 0.35 0.35 0 1 1 -0.33 0.11 " +
      "C -0.33 0 -0.23 -0.16 0 -0.48 Z",
  ],
  // Three bumps over a flat base.
  [
    "cloud",
    "M -0.42 0.22 A 0.17 0.17 0 0 1 -0.36 -0.1 A 0.2 0.2 0 0 1 -0.02 -0.26 " +
      "A 0.19 0.19 0 0 1 0.33 -0.12 A 0.18 0.18 0 0 1 0.42 0.22 Z",
  ],
  // A nucleus inside two crossed elliptical orbits.
  [
    "atom",
    `${circle(0, 0, 0.1)} M -0.45 -0.17 A 0.49 0.19 45 1 1 0.45 0.17 A 0.49 0.19 45 1 1 -0.45 -0.17 Z ` +
      "M -0.45 0.17 A 0.49 0.19 135 1 1 0.45 -0.17 A 0.49 0.19 135 1 1 -0.45 0.17 Z",
  ],
  // A globe with a ring across it.
  ["planet", `${circle(0, 0, 0.3)} M -0.48 0.09 A 0.5 0.14 -12 1 0 0.48 -0.09`],
  ["star", STAR],
  // A ring of teeth around a hub.
  ["gear", `${circle(0, 0, 0.34)} ${circle(0, 0, 0.13)} ${GEAR_TEETH}`],
  // A head over shoulders.
  ["person", `${circle(0, -0.28, 0.16)} M -0.28 0.5 C -0.28 0.1 0.28 0.1 0.28 0.5 Z`],
  // A bulb with a screw base.
  [
    "bulb",
    `${circle(0, -0.14, 0.26)} M -0.12 0.14 L -0.12 0.34 L 0.12 0.34 L 0.12 0.14 ` +
      "M -0.09 0.42 L 0.09 0.42",
  ],
  // A shaft with a solid head, pointing right.
  ["arrow", "M -0.45 0 L 0.18 0 M 0.18 -0.16 L 0.45 0 L 0.18 0.16 Z"],
  // A membrane with a nucleus, slightly off-centre as a cell's is.
  ["cell", `${circle(0, 0, 0.45)} ${circle(0.09, -0.06, 0.14)}`],
]);

/** The names §3.1 lists, in its own order, so a test can assert none went missing. */
export const STENCIL_NAMES: readonly string[] = [...STENCIL_PATHS.keys()];
