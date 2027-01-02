import { describe, expect, it } from "vitest";
import { isPathData } from "./pathData";
import { STENCIL_PATHS } from "./renderers/stencils";

/**
 * The accept table is the load-bearing half.
 *
 * A validator that rejects data a browser renders costs the 1.8a gate a skipped line for nothing,
 * and the forms most likely to come back from a model are exactly the compact ones minified SVG is
 * full of: an implicit `L` after a moveto, no separators at all, a sign or a second decimal point
 * starting the next number, unseparated arc flags, exponents. Every one of them is here, and every
 * one was run through a prototype of this scanner before the module existed.
 */

const ACCEPT = [
  "M10 10 L90 90",
  "M10 10 L90 90 Z",
  "M10,10 90,90",
  "m0 0 h10 v10 h-10 z",
  "M0 0 C10 10 20 20 30 30",
  "M0 0 c10 10 20 20 30 30 40 40 50 50 60 60",
  "M0 0 A5 5 0 0 1 10 10",
  "M0 0 a5 5 0 0110 10",
  "M0 0 A5 5 0 1 0 10 10 A5 5 0 0 1 20 20",
  "M1e2 1e2 L2.5e-1 .5",
  "M0 0 Q5 5 10 10 T20 20",
  "M0 0 S5 5 10 10",
  "  M 0 0 L 10 10  ",
  "M0 0L10 10Z",
  "M0 0 H10 V10 h-10 z M20 20 h5 z",
  "M10-5L1.5.5",
  "M0 0 a5 5 0 01-10 10",
  " M0 0 L1 1 ",
  "M.5.5L1 1",
  "M0 0L1e1 1E1",
  "M0 0 l1-1 2-2 3-3",
];

const REJECT = [
  "",
  "   ",
  "url(#x)",
  "L10 10",
  "M",
  "M0 0 C",
  "M0 0 A5 5 0 2 1 10 10",
  "M0 0 Ztest",
  'M0 0 L10 10 "',
  "M0 0 L10 10 <script>",
  "M0 0 X10 10",
  "M0 0 L10 10 #fff",
  "M0,,0 L10 10",
  "M0 0 L10 10 javascript:alert(1)",
  "a5 5 0 01-10 10",
];

describe("isPathData accepts what a browser draws", () => {
  it.each(ACCEPT)("accepts %j", (data) => {
    expect(isPathData(data)).toBe(true);
  });
});

describe("isPathData rejects what is not path data", () => {
  it.each(REJECT)("rejects %j", (data) => {
    expect(isPathData(data)).toBe(false);
  });
});

describe("the reasons each rejection is a rejection", () => {
  it("requires a moveto first, because nothing else has a start point", () => {
    expect(isPathData("L10 10")).toBe(false);
    expect(isPathData("Z")).toBe(false);
    expect(isPathData("M0 0 L10 10")).toBe(true);
  });

  it("requires the first argument set of a command, and tolerates a short later one", () => {
    expect(isPathData("M0 0 C1 1")).toBe(false);
    expect(isPathData("M0 0 C1 1 2 2 3 3")).toBe(true);
  });

  it("reads an arc's flags as one character each, so 0110 is two flags and a number", () => {
    expect(isPathData("M0 0 a5 5 0 0110 10")).toBe(true);
    // `2` is not a flag; the shorthand makes this the only way to catch it.
    expect(isPathData("M0 0 a5 5 0 2110 10")).toBe(false);
  });

  it("allows exactly one comma between numbers", () => {
    expect(isPathData("M0,0 L1,1")).toBe(true);
    expect(isPathData("M0,,0 L1,1")).toBe(false);
  });
});

describe("our own stencils", () => {
  /**
   * `STENCIL_PATHS` is engine-authored, not model input, so it never passes through this check at
   * runtime — which is exactly why it is worth asserting here: a typo in a stencil is otherwise an
   * invisible icon on a real board and nothing else.
   */
  it.each([...STENCIL_PATHS.keys()])("%s is valid path data", (name) => {
    const data = STENCIL_PATHS.get(name);
    expect(data).toBeDefined();
    expect(isPathData(data ?? "")).toBe(true);
  });
});
