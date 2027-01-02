import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { DRAWN_PRESETS } from "./presets/index";
import { render, type RenderResult } from "./render";

/**
 * The same document rendered flat and rendered by hand, compared — the unit half of slice 2c.
 *
 * Its own file rather than a block in `render.test.ts`, which is at 188 code lines against a 200 cap
 * and is about the root, precedence and reporting. `renderers/rough.test.ts` owns the RENDERER: one
 * node in, op sets out. This owns the assembled tree, which is where the claims a reader actually
 * cares about live — "no straight-edged element survives", "the exclusions really are excluded",
 * "a verb can still address a sketched node".
 *
 * **It is deliberately the same fixture and the same counts as `e2e/board.spec.ts`.** Two readers of
 * one contract, each tested only against itself, is how slice 3 shipped two blank boards; if the
 * numbers here and the numbers in the browser ever disagree, one of them is lying and the pair is
 * what says so. The flat baseline is not assumed either — `render.scenes.test.ts:61-72` already pins
 * this fixture at 2 paths, 4 polygons, 2 ellipses and 1 rect.
 */

const PRESETS = new Set(DRAWN_PRESETS.map((preset) => preset.id));
const LANGS = new Set(["en", "hi"]);

/** §3.1's own plants scene: every shape kind, four arrows, two stencils, four labels. */
const PLANTS = `S flat_vector hi
ico sun 22 18 sun 14
ico leaf 80 58 leaf 40
@s1
arr l1 sun leaf "सूरज की रोशनी" y
@s2
circ co2 22 70 6 "CO₂" d
arr l2 co2 leaf d
circ h2o 80 92 6 "पानी" b
arr l3 h2o leaf b
@s3
box sugar 128 40 26 12 "शर्करा" g
arr l4 leaf sugar g
pulse leaf ~2 loop`;

function run(preset: string, text = PLANTS): RenderResult {
  const { doc } = parseScene(
    { text, preset: "flat_vector", lang: "hi" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  return render(document, doc, { preset });
}

function tags(result: RenderResult, selector: string): number {
  return result.root.querySelectorAll(selector).length;
}

describe("the plants scene drawn by hand instead of flat", () => {
  const sketched = run("doodle");
  const flat = run("flat_vector");

  it("renders every command either way, so the contrast is about HOW not WHETHER", () => {
    expect(sketched.unrendered).toEqual([]);
    expect(flat.unrendered).toEqual([]);
    expect(sketched.fellBack).toBe(false);
  });

  /**
   * The row that carries the whole claim: R2's primitives are GONE, not merely outnumbered.
   *
   * A sketch renderer that drew its wobble alongside the straight geometry would still look
   * hand-drawn in a screenshot and would double every element the audit has to measure.
   */
  it.each(["ellipse", "rect", "line"])("leaves no %s behind", (selector) => {
    expect(tags(flat, selector), `${selector} in the flat control`).toBeGreaterThan(0);
    expect(tags(sketched, selector)).toBe(0);
  });

  /**
   * 9 = the 2 stencils, which RS leaves alone, plus the 7 shapes it redrew: `circ co2`, `circ h2o`,
   * `box sugar` and the four arrow shafts. One op set per shape, because nothing is filled.
   */
  it("redraws the seven sketchable shapes as paths, beside the two stencils", () => {
    expect(tags(flat, "path")).toBe(2);
    expect(tags(sketched, "path")).toBe(9);
  });

  /**
   * Split by `transform` because the two kinds of path are otherwise indistinguishable in a count,
   * and they mean opposite things: a stencil carries `translate(x y) scale(s)` from
   * `renderers/svg.ts`, and a sketched mark carries no transform at all because rough emits absolute
   * coordinates. `e2e/board.spec.ts` has to pause the board before reading this row — `doodle`'s
   * enter verb is `pop`, which writes a transform on every mark with a centre inside one frame —
   * which is exactly why the total above ships beside it. Here no clock has run.
   */
  it("distinguishes the sketched marks from the placed stencils", () => {
    expect(tags(sketched, "path:not([transform])")).toBe(7);
    expect(tags(sketched, "path[transform]")).toBe(2);
    for (const mark of sketched.root.querySelectorAll("path:not([transform])")) {
      const data = mark.getAttribute("d") ?? "";
      expect(data, "a sketched mark is curves, not straight geometry").toContain("C");
      expect(mark.getAttribute("stroke-width")).toBe("var(--stroke-w)");
    }
  });

  /** D4's three exclusions, in the assembled tree rather than one renderer call at a time. */
  it("keeps the arrowheads, the labels and the stencils flat", () => {
    expect(tags(sketched, "polygon")).toBe(4);
    expect(tags(flat, "polygon")).toBe(4);
    expect(tags(sketched, "text")).toBe(4);
    expect(tags(flat, "text")).toBe(4);
  });
});

describe("a sketched node is still a node a verb can address", () => {
  const sketched = run("doodle");

  /**
   * The handle, not the picture. `renderNode.ts` reads `baseTransform` off the element and estimates
   * `length` from DECLARED geometry — so a renderer that replaced a `<rect>` with a `<path>` could
   * plausibly have broken both, and `pulse`, `pop` and `draw` all read one or the other.
   */
  it("keeps its centre and its declared length after being redrawn", () => {
    const box = sketched.nodes.get("sugar");
    expect(box?.marks[0]?.tagName).toBe("path");
    expect(box?.baseTransform).toBeNull();
    expect(box?.centre).toEqual({ x: 141, y: 46 });
    // The rectangle's perimeter from the document's own numbers, which is what `draw` reveals
    // against — never the wobbled path's real length, which only the host could measure.
    expect(box?.length).toBeCloseTo(2 * (26 + 12), 5);
  });

  it("gives the scene's one verb a target, exactly as the flat render does", () => {
    expect(sketched.verbs.map((resolved) => resolved.verb.verb)).toEqual(["pulse"]);
    expect(sketched.enters).toHaveLength(8);
  });
});

describe("a path line rough cannot parse", () => {
  /**
   * `M0 0 a5 5 0 0110 10` is the arc flag SHORTHAND: legal SVG that every browser renders, and that
   * `path-data-parser` 0.1.0 throws "Path data ended short" on. The parser accepts the line on
   * purpose — narrowing it would cost the 1.8a gate a skipped line for something R2 draws perfectly
   * — so this is the render-level half of the guard `renderers/rough.test.ts` proves per call.
   */
  const scene = 'S flat_vector hi\npath q "M0 0 a5 5 0 0110 10"\nbox b 20 20 40 20';

  it("draws that one node flat, sketches the rest, and files a repair", () => {
    const result = run("doodle", scene);
    expect(result.unrendered).toEqual([]);
    expect(result.repairs.map((repair) => repair.kind)).toEqual(["unsketched"]);
    expect(result.nodes.get("q")?.marks[0]?.getAttribute("d")).toBe("M0 0 a5 5 0 0110 10");
    expect(result.nodes.get("b")?.marks[0]?.getAttribute("d") ?? "").toContain("C");
  });
});
