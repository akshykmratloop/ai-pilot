import { describe, expect, it } from "vitest";
import { parseScene } from "../parser";
import { DRAWN_PRESETS } from "../presets/index";
import type { BoardPreset, RoughStyle } from "../presets/types";
import type { Repair, SceneNode } from "../sceneGraph";
import { seedOf, sketchMarks, sketchSegment } from "./rough";
import { drawShape, type RenderContext } from "./svg";

/**
 * RS, driven through the real parser for the reason slice 1 learned the hard way: a hand-built node
 * encodes what I believe the parser produces, and §3.1's own lines are what it actually produces.
 *
 * The preset here is a local literal rather than one of the three shipped ones, because this file is
 * about the RENDERER. `presets/sketch.test.ts` owns the shipped numbers, and a test that read them
 * from the table would silently change meaning the next time they are tuned in a browser.
 */

const STYLE: RoughStyle = { roughness: 1.2, bowing: 1, maxOffsetUnits: 0.5 };
const PRESETS = new Set([...DRAWN_PRESETS.map((preset) => preset.id), "doodle"]);
const LANGS = new Set(["en", "hi"]);

function preset(sketch: RoughStyle | null): BoardPreset {
  return { ...(DRAWN_PRESETS[0] as BoardPreset), sketch };
}

function context(sketch: RoughStyle | null, repairs: Repair[] = []): RenderContext {
  return { doc: document, preset: preset(sketch), floorUnits: 2, repairs };
}

function nodeOf(line: string): SceneNode {
  const { doc } = parseScene(
    { text: `S flat_vector en\n${line}`, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  const node = doc.entries.find((entry) => entry.entry === "node");
  expect(node, `"${line}" did not parse into a node`).toBeDefined();
  return node as SceneNode;
}

function marksFor(line: string, repairs: Repair[] = []): SVGElement[] {
  return sketchMarks(context(STYLE, repairs), nodeOf(line)) ?? [];
}

const SHAPES = [
  ["box", "box b 20 20 120 60"],
  ["circ", "circ c 80 50 30"],
  ["ell", "ell e 20 20 60 40"],
  ["line", "line l 10 10 90 90"],
  ["poly", "poly p 10 10 50 10 30 40"],
  ["path", 'path q "M10 10 L90 90"'],
] as const;

describe("every shape RS sketches", () => {
  it.each(SHAPES)("draws %s as path data", (_name, line) => {
    const marks = marksFor(line);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) {
      expect(mark.tagName).toBe("path");
      expect(mark.getAttribute("d") ?? "").not.toBe("");
    }
  });

  /** No `fill` is passed, so rough returns exactly one op set — one node, one element. */
  it.each(SHAPES)("emits exactly one element for %s, because nothing is filled", (_name, line) => {
    expect(marksFor(line)).toHaveLength(1);
  });

  it("wobbles: the path data is curves, not the straight geometry R2 would emit", () => {
    expect(marksFor("box b 20 20 120 60")[0]?.getAttribute("d")).toContain("C");
  });
});

describe("the commands RS deliberately leaves flat", () => {
  /**
   * Each of these has a REASON, and a reason that is not asserted is indistinguishable in a diff
   * from having forgotten: a stencil is path data in a unit box placed with `scale(40)`, so its
   * wobble would be multiplied forty-fold; text is text; an arrowhead is 2.5 units of filled
   * triangle.
   */
  it.each([
    ["a stencil icon", "ico sun 22 18 sun 14"],
    ["an emoji icon", 'ico e 22 18 "🌞" 14'],
    ["text", 'txt t 80 92 "hello"'],
  ])("%s is not sketched", (_name, line) => {
    expect(sketchMarks(context(STYLE), nodeOf(line))).toBeNull();
  });

  it("keeps an arrowhead flat while sketching its shaft", () => {
    const drawn = drawShape(context(STYLE), nodeOf("circ c 80 50 30"));
    expect(drawn?.marks[0]?.tagName).toBe("path");
    const shaft = sketchSegment(
      context(STYLE),
      nodeOf("circ c 80 50 30"),
      { x: 0, y: 0 },
      { x: 9, y: 9 },
    );
    expect(shaft?.[0]?.tagName).toBe("path");
  });
});

describe("a flat preset", () => {
  it("sketches nothing at all", () => {
    for (const [, line] of SHAPES) {
      expect(sketchMarks(context(null), nodeOf(line)), line).toBeNull();
    }
  });
});

describe("determinism", () => {
  it("draws the same node identically twice", () => {
    expect(marksFor("box b 20 20 120 60")[0]?.getAttribute("d")).toBe(
      marksFor("box b 20 20 120 60")[0]?.getAttribute("d"),
    );
  });

  it("draws two different ids differently, so a scene is not a stamp", () => {
    expect(marksFor("box a 20 20 120 60")[0]?.getAttribute("d")).not.toBe(
      marksFor("box b 20 20 120 60")[0]?.getAttribute("d"),
    );
  });

  it("changes with the style, which is what makes a sketch-to-sketch restyle visible", () => {
    const node = nodeOf("box b 20 20 120 60");
    const loose = sketchMarks(context({ roughness: 2.4, bowing: 2, maxOffsetUnits: 0.9 }), node);
    const tight = sketchMarks(context({ roughness: 0.4, bowing: 0.2, maxOffsetUnits: 0.2 }), node);
    expect(loose?.[0]?.getAttribute("d")).not.toBe(tight?.[0]?.getAttribute("d"));
  });

  it("derives a seed inside rough's usable range, never 0 and never the last value", () => {
    for (const id of ["a", "sun", "leaf_1", "", "z".repeat(12)]) {
      const seed = seedOf(id, 3);
      expect(seed).toBeGreaterThanOrEqual(1);
      expect(seed).toBeLessThanOrEqual(2 ** 31 - 2);
      expect(Number.isInteger(seed)).toBe(true);
    }
  });
});

describe("preserveVertices keeps the document's own coordinates", () => {
  /**
   * The reason it is set. `geometry.ts` pushes an arrow to a shape's BORDER and centres its label
   * from the declared numbers, so a corner that wandered half a unit would leave an arrow tip
   * floating off its box — a layout defect produced by a style choice, which R3 would then report as
   * a model error.
   */
  it("starts a box at its declared corner", () => {
    expect(marksFor("box b 20 20 120 60")[0]?.getAttribute("d")).toMatch(/^M20 20/);
  });
});

describe("when rough itself throws", () => {
  /**
   * Not hypothetical: `M0 0 a5 5 0 0110 10` is the arc flag SHORTHAND, legal SVG that every browser
   * renders, and `path-data-parser` 0.1.0 throws "Path data ended short" on it. The parser accepts
   * the line (rejecting it would cost the 1.8a gate a skipped line for something R2 draws perfectly),
   * so the renderer is what keeps one bad path from blanking the scene.
   */
  it("draws that node flat and files a repair rather than swallowing it", () => {
    const repairs: Repair[] = [];
    const node = nodeOf('path q "M0 0 a5 5 0 0110 10"');
    expect(sketchMarks(context(STYLE, repairs), node)).toBeNull();
    expect(repairs).toHaveLength(1);
    expect(repairs[0]?.kind).toBe("unsketched");
    expect(repairs[0]?.detail).toContain("drawn flat");
  });

  it("still puts the shape on the board, through R2", () => {
    const repairs: Repair[] = [];
    const drawn = drawShape(context(STYLE, repairs), nodeOf('path q "M0 0 a5 5 0 0110 10"'));
    expect(drawn?.marks[0]?.tagName).toBe("path");
    expect(drawn?.marks[0]?.getAttribute("d")).toBe("M0 0 a5 5 0 0110 10");
    expect(repairs[0]?.kind).toBe("unsketched");
  });
});
