import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { render, type RenderResult } from "./render";

/**
 * The node Map and the verb resolver — what slice 2b's clock addresses.
 *
 * `dom.ts` keeps `id` off the attribute whitelist and justifies it by saying elements "are tracked
 * in a `Map` the renderer owns instead". That Map did not exist until this slice, so these cases
 * are the first thing that makes the comment true.
 */

const PRESETS = new Set(["flat_vector", "anim_2d"]);
const LANGS = new Set(["en", "hi"]);

function draw(text: string): RenderResult {
  const { doc } = parseScene(
    { text, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  return render(document, doc, { preset: "flat_vector" });
}

describe("RenderResult.nodes", () => {
  it("keys every drawn node by its id", () => {
    const result = draw(`S flat_vector en\nbox a 10 10 20 20\ncirc b 80 50 10`);
    expect([...result.nodes.keys()].sort()).toEqual(["a", "b"]);
  });

  it("omits a node no renderer drew, so a verb on it cannot resolve", () => {
    const result = draw(`S flat_vector en\nchart c bar 10 10 20 20 "A:1"`);
    expect(result.nodes.has("c")).toBe(false);
  });

  it("separates a labelled shape's marks from its label", () => {
    const node = draw(`S flat_vector en\nbox a 10 10 40 20 "Hello"`).nodes.get("a");
    expect(node?.marks).toHaveLength(1);
    expect(node?.marks[0]?.tagName).toBe("rect");
    expect(node?.label?.tagName).toBe("text");
    expect(node?.label?.textContent).toBe("Hello");
  });

  it("gives an arrow both its shaft and its head as marks, so a verb moves them together", () => {
    const node = draw(`S flat_vector en\ncirc a 20 20 5\ncirc b 80 80 5\narr l a b`).nodes.get("l");
    expect(node?.marks.map((mark) => mark.tagName)).toEqual(["line", "polygon"]);
  });

  it("reports no label for an unlabelled shape rather than an empty text node", () => {
    expect(draw(`S flat_vector en\ncirc a 80 50 10`).nodes.get("a")?.label).toBeNull();
  });

  /**
   * The regression this field exists for. `renderers/svg.ts` places a stencil with its own
   * `transform`, so a verb that wrote `transform` outright would erase the placement — and §3.1's
   * first worked scene animates exactly one node, an `ico`.
   */
  it("captures the placement transform a stencil icon already carries", () => {
    const node = draw(`S flat_vector en\nico sun 22 18 sun 14`).nodes.get("sun");
    expect(node?.baseTransform).toMatch(/^translate\(22 18\) scale\(/);
  });

  it("reports no base transform for a shape that carries none", () => {
    expect(draw(`S flat_vector en\nbox a 10 10 20 20`).nodes.get("a")?.baseTransform).toBeNull();
  });

  it("centres a box on the middle of its declared box, not its corner (G18)", () => {
    expect(draw(`S flat_vector en\nbox a 10 20 40 20`).nodes.get("a")?.centre).toEqual({
      x: 30,
      y: 30,
    });
  });

  it("centres an arrow on the midpoint of its resolved ends", () => {
    const result = draw(`S flat_vector en\ncirc a 20 20 4\ncirc b 60 20 4\narr l a b`);
    expect(result.nodes.get("l")?.centre?.y).toBe(20);
    expect(result.nodes.get("l")?.centre?.x).toBe(40);
  });
});

describe("RenderResult.verbs", () => {
  it("binds a verb to the node it addresses", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 10\npulse a ~2 loop`);
    expect(result.verbs).toHaveLength(1);
    expect(result.verbs[0]?.verb.verb).toBe("pulse");
    expect(result.verbs[0]?.target).toBe(result.nodes.get("a"));
  });

  /** G12: a verb may precede its node, exactly as an arrow may precede its target. */
  it("resolves a verb written ABOVE the node it addresses", () => {
    const result = draw(`S flat_vector en\npulse a ~2\ncirc a 80 50 10`);
    expect(result.verbs).toHaveLength(1);
    expect(result.unrendered).toEqual([]);
  });

  it("reports a verb whose target never drew, instead of dropping it", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 10\npulse ghost ~2`);
    expect(result.verbs).toHaveLength(0);
    expect(result.unrendered).toEqual([{ line: 3, command: "pulse", reason: "no_target" }]);
  });

  /** G2's dotted child target: nothing draws a layout child until 1.8b. */
  it("reports a dotted id.member target", () => {
    const result = draw(`S flat_vector en\nbox a 10 10 20 20\nhi a.0`);
    expect(result.verbs).toHaveLength(0);
    expect(result.unrendered[0]?.reason).toBe("no_target");
  });

  it("reports an orbit whose named centre never drew", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 10\norbit a ghost 20 1`);
    expect(result.verbs).toHaveLength(0);
    expect(result.unrendered[0]?.reason).toBe("no_target");
  });

  it("resolves an orbit that names a centre which drew", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 4\ncirc sun 40 40 8\norbit a sun 20 1`);
    expect(result.verbs).toHaveLength(1);
    expect(result.verbs[0]?.about).toBe(result.nodes.get("sun"));
  });

  it("resolves an orbit with the centre omitted, leaving the default to the clock", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 4\norbit a 20 1`);
    expect(result.verbs).toHaveLength(1);
    expect(result.verbs[0]?.about).toBeNull();
  });

  /** The camera is 3D, and task 2.4 owns it. */
  it("reports an orbit of cam3 rather than animating nothing", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 10\norbit cam3 y 1`);
    expect(result.verbs).toHaveLength(0);
    expect(result.unrendered[0]?.reason).toBe("no_target");
  });

  /**
   * `path` has no declared geometry, so it has no rotation origin. A verb that turns or scales it
   * would otherwise pivot on the viewBox corner and fling the shape off the board.
   */
  it("reports a turning verb on a node with no centre, but allows a fade", () => {
    const spun = draw(`S flat_vector en\npath p "M10 10 L50 50"\nspin p ~2`);
    expect(spun.verbs).toHaveLength(0);
    const faded = draw(`S flat_vector en\npath p "M10 10 L50 50"\nfade p ~2`);
    expect(faded.verbs).toHaveLength(1);
  });

  it("leaves the DOM identical to what the flat arrays produced", () => {
    const result = draw(`S flat_vector en\nbox a 10 10 40 20 "Hi"\ncirc b 80 50 10`);
    const drawn = [...result.root.querySelectorAll("svg > g > *")];
    expect(drawn.map((element) => element.tagName)).toEqual(["rect", "text", "ellipse"]);
  });
});
