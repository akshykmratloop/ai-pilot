// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CANVAS_CENTRE, anchorOn, centreOf, geometryOf, headPoints, round } from "./geometry";

describe("geometryOf reads G18's coordinate semantics", () => {
  /** `box` maps straight onto `<rect>`, so `x y` is the corner and the centre is derived. */
  it("treats a box's x y as its top-left corner", () => {
    expect(geometryOf("box", [10, 20, 40, 30])).toEqual({
      kind: "rect",
      x: 10,
      y: 20,
      w: 40,
      h: 30,
    });
    expect(centreOf(geometryOf("box", [10, 20, 40, 30]) as never)).toEqual({ x: 30, y: 35 });
  });

  /**
   * `ell` follows `box` rather than `circ`: what matters is that two shapes a model places side by
   * side agree with each other, and `<ellipse>` needs a centre, so the conversion happens here.
   */
  it("treats an ell's x y as the bounding box's corner and converts to a centre", () => {
    expect(geometryOf("ell", [10, 20, 40, 30])).toEqual({
      kind: "ellipse",
      cx: 30,
      cy: 35,
      rx: 20,
      ry: 15,
    });
  });

  /** A radius has no corner to measure from, so `circ` is the one shape centred on its `x y`. */
  it("treats a circ's x y as its centre", () => {
    expect(geometryOf("circ", [22, 70, 6])).toEqual({
      kind: "ellipse",
      cx: 22,
      cy: 70,
      rx: 6,
      ry: 6,
    });
  });

  it.each(["txt", "ico", "lbl"])("treats %s's x y as an anchor point", (command) => {
    expect(geometryOf(command, [80, 92, 5])).toEqual({ kind: "point", x: 80, y: 92 });
  });

  it("reads a line and a poly as their declared points", () => {
    expect(geometryOf("line", [0, 0, 10, 20])).toEqual({
      kind: "points",
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 20 },
      ],
    });
    const poly = geometryOf("poly", [0, 0, 10, 0, 10, 10]);
    expect(poly).toHaveProperty("points", [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ]);
  });

  it("drops a trailing odd number rather than inventing a coordinate", () => {
    expect(geometryOf("poly", [0, 0, 10, 0, 99])).toHaveProperty("points", [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
  });

  /**
   * `path` keeps its geometry inside the `d` string and `commandTable.ts` gives it no numbers, so
   * there is nothing to anchor to without writing a path parser this slice does not need.
   */
  it("has no geometry for a path, a chart or an unknown command", () => {
    expect(geometryOf("path", [])).toBeNull();
    expect(geometryOf("chart", [16, 14, 128, 70])).toBeNull();
    expect(geometryOf("__proto__", [1, 2])).toBeNull();
  });

  it("has no geometry for a line with too few numbers to make a point pair", () => {
    expect(geometryOf("line", [0, 0])).toBeNull();
  });
});

describe("centreOf", () => {
  /** Neither end of a `line` is more its centre than the other, so the centroid it is. */
  it("uses the centroid of a line's and a poly's points", () => {
    expect(centreOf(geometryOf("line", [0, 0, 10, 20]) as never)).toEqual({ x: 5, y: 10 });
    expect(centreOf(geometryOf("poly", [0, 0, 12, 0, 0, 12]) as never)).toEqual({ x: 4, y: 4 });
  });
});

describe("anchorOn finds the border, which is what §3.1 means by auto-anchor", () => {
  const box = geometryOf("box", [10, 10, 20, 20]) as never;
  const circ = geometryOf("circ", [0, 0, 10]) as never;

  /** Centre-to-centre would bury both ends of every arrow underneath the shapes it joins. */
  it("leaves a box through the edge the target lies beyond", () => {
    expect(anchorOn(box, { x: 100, y: 20 })).toEqual({ x: 30, y: 20 });
    expect(anchorOn(box, { x: 20, y: 100 })).toEqual({ x: 20, y: 30 });
    expect(anchorOn(box, { x: -100, y: 20 })).toEqual({ x: 10, y: 20 });
  });

  it("leaves a box through the corner on an exact diagonal", () => {
    expect(anchorOn(box, { x: 100, y: 100 })).toEqual({ x: 30, y: 30 });
  });

  it("leaves a circle at its radius, in the direction of the target", () => {
    expect(anchorOn(circ, { x: 50, y: 0 })).toEqual({ x: 10, y: 0 });
    const diagonal = anchorOn(circ, { x: 50, y: 50 });
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(10, 6);
  });

  /**
   * The exact ray intersection, not `(cx + rx·cosθ, cy + ry·sinθ)` for the ray's own angle — that
   * lands on the ellipse but not where the ray crosses it, which on a flat `ell` is visibly wrong.
   */
  it("crosses an ellipse where the ray actually meets it", () => {
    const ell = geometryOf("ell", [0, 0, 40, 20]) as never; // cx 20, cy 10, rx 20, ry 10
    const hit = anchorOn(ell, { x: 120, y: 60 });
    expect((hit.x - 20) ** 2 / 400 + (hit.y - 10) ** 2 / 100).toBeCloseTo(1, 6);
    // The ray from (20,10) toward (120,60) has slope 0.5, and the hit must sit on it.
    expect((hit.y - 10) / (hit.x - 20)).toBeCloseTo(0.5, 6);
  });

  it("returns the centre when the target sits exactly on it", () => {
    expect(anchorOn(box, { x: 20, y: 20 })).toEqual({ x: 20, y: 20 });
    expect(anchorOn(circ, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it("returns the point itself for a sizeless node, which has no border to leave", () => {
    const point = geometryOf("ico", [22, 18]) as never;
    expect(anchorOn(point, { x: 80, y: 58 })).toEqual({ x: 22, y: 18 });
  });

  /** A zero-radius circle is legal input and must not produce a NaN coordinate. */
  it("survives a zero-sized shape", () => {
    const flat = geometryOf("circ", [5, 5, 0]) as never;
    expect(anchorOn(flat, { x: 50, y: 50 })).toEqual({ x: 5, y: 5 });
  });
});

describe("headPoints", () => {
  it("puts the tip first and two wings behind it", () => {
    const points = headPoints({ x: 10, y: 0 }, { x: 0, y: 0 }, 2).split(" ");
    expect(points).toHaveLength(3);
    expect(points[0]).toBe("10,0");
    expect(points.slice(1)).toEqual(["8,1", "8,-1"]);
  });

  it("points the head along the shaft, whatever direction that is", () => {
    const points = headPoints({ x: 0, y: 10 }, { x: 0, y: 0 }, 2).split(" ");
    expect(points[0]).toBe("0,10");
    expect(points.slice(1)).toEqual(["-1,8", "1,8"]);
  });

  /** A zero-length shaft has no direction; it must degrade, not emit NaN. */
  it("does not emit NaN when the tail and tip coincide", () => {
    expect(headPoints({ x: 4, y: 4 }, { x: 4, y: 4 }, 2)).toBe("4,4");
  });
});

describe("constants", () => {
  it("puts the fallback anchor at the centre of the 160x100 canvas", () => {
    expect(CANVAS_CENTRE).toEqual({ x: 80, y: 50 });
  });

  it("rounds to three decimals", () => {
    expect(round(1 / 3)).toBe(0.333);
    expect(round(2)).toBe(2);
  });
});
