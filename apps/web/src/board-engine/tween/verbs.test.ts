import { describe, expect, it } from "vitest";
import { createSvg } from "../dom";
import { parseScene } from "../parser";
import { render } from "../render";
import type { RenderedNode } from "../render";
import { VERBS } from "../commandTable";
import { compose, SHIPPED_VERBS, writerFor } from "./verbs";

const PRESETS = new Set(["flat_vector", "anim_2d"]);
const LANGS = new Set(["en", "hi"]);

function nodeFrom(line: string, id: string): RenderedNode {
  const { doc } = parseScene(
    { text: `S flat_vector en\n${line}`, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  const node = render(document, doc, { preset: "flat_vector" }).nodes.get(id);
  expect(node, `"${line}" drew no node "${id}"`).toBeDefined();
  return node as RenderedNode;
}

/** Applies a verb at a progress and returns the first mark's transform. */
function transformAt(node: RenderedNode, verb: string, t: number, args: number[] = []): string {
  writerFor(verb, args)?.(node, t);
  return node.marks[0]?.getAttribute("transform") ?? "";
}

describe("compose", () => {
  /**
   * The defect two review rounds found, in the order they found it. SVG applies a transform list
   * RIGHT TO LEFT, so the rightmost factor acts on the geometry first. `renderers/svg.ts` places a
   * stencil with `translate(x y) scale(s)`; putting the verb on the right would run it inside the
   * stencil's unit space, where a centring translate is multiplied by that scale.
   */
  it("puts the verb on the LEFT, so it applies after placement", () => {
    expect(compose("rotate(30)", "translate(80 58) scale(40)")).toBe(
      "rotate(30) translate(80 58) scale(40)",
    );
  });

  it("is the verb alone when the mark carries no placement transform", () => {
    expect(compose("rotate(30)", null)).toBe("rotate(30)");
  });

  it("reduces to the base transform when the verb writes nothing", () => {
    expect(compose("", "translate(80 58) scale(40)")).toBe("translate(80 58) scale(40)");
  });

  it("is empty when there is neither", () => {
    expect(compose("", null)).toBe("");
  });
});

describe("a stencil icon keeps its placement", () => {
  /**
   * §3.1's first worked scene animates exactly one node — `pulse leaf ~2 loop` on an `ico`. Asserted
   * at a MID-animation tick on purpose: at rest both composition orders are identical, so a
   * rest-state assertion would pass against the broken order and prove nothing.
   */
  it("still carries its translate and scale mid-pulse", () => {
    const node = nodeFrom("ico leaf 80 58 leaf 40", "leaf");
    expect(node.baseTransform).not.toBeNull();
    const mid = transformAt(node, "pulse", 0.5);
    expect(mid).toContain("translate(80 58)");
    expect(mid).toContain("scale(40)");
    expect(mid.indexOf("scale(40)")).toBeGreaterThan(mid.indexOf("scale(1.08"));
  });

  /**
   * At rest the verb contributes `scale(1)` — an identity wrapper rather than nothing, which is
   * mathematically the placement transform and renders identically. Asserted as "the base survives
   * and the verb scales by exactly 1", not as string equality, because the wrapper is expected.
   */
  it("is back at its placement transform at rest, identity wrapper and all", () => {
    const node = nodeFrom("ico leaf 80 58 leaf 40", "leaf");
    const rest = transformAt(node, "pulse", 1);
    expect(rest.endsWith(node.baseTransform ?? "")).toBe(true);
    expect(rest).toContain("scale(1)");
    expect(rest).not.toMatch(/scale\(1\.\d/);
  });
});

describe("transform verbs", () => {
  it("spins about the shape's own centre, not the viewBox corner", () => {
    const node = nodeFrom('box a 10 20 40 20 "x"', "a");
    expect(transformAt(node, "spin", 0.25)).toBe("translate(30 30) rotate(90) translate(-30 -30)");
  });

  it("moves by a RELATIVE delta, as prompts/scene.ts teaches", () => {
    const node = nodeFrom("circ a 80 50 10", "a");
    expect(transformAt(node, "move", 1, [12, -4])).toBe("translate(12 -4)");
  });

  it("returns a pulse to scale 1 at both ends of its cycle", () => {
    const node = nodeFrom("circ a 80 50 10", "a");
    expect(transformAt(node, "pulse", 0)).toContain("scale(1)");
    expect(transformAt(node, "pulse", 1)).toContain("scale(1)");
  });

  it("settles a shake back to no displacement", () => {
    const node = nodeFrom("circ a 80 50 10", "a");
    expect(transformAt(node, "shake", 1)).toBe("translate(0 0)");
  });

  it("orbits at the given radius", () => {
    const node = nodeFrom("circ a 80 50 4", "a");
    expect(transformAt(node, "orbit", 0, [20, 1])).toBe("translate(20 0)");
  });

  /** A `path` has no declared centre; `renderVerbs` already refuses it, and this is the backstop. */
  it("writes nothing for a turning verb on a node with no centre", () => {
    const node = nodeFrom('path p "M10 10 L50 50"', "p");
    expect(node.centre).toBeNull();
    expect(transformAt(node, "spin", 0.5)).toBe("");
  });

  it("moves a labelled shape's label with its mark, so the node does not tear in half", () => {
    const node = nodeFrom('box a 10 20 40 20 "Hi"', "a");
    writerFor("move", [10, 0])?.(node, 1);
    expect(node.label?.getAttribute("transform")).toBe("translate(10 0)");
    expect(node.marks[0]?.getAttribute("transform")).toBe("translate(10 0)");
  });
});

describe("draw", () => {
  it("retracts the dash offset to zero as it completes", () => {
    const node = nodeFrom("box a 10 10 40 20", "a");
    writerFor("draw", [])?.(node, 0);
    const start = Number(node.marks[0]?.getAttribute("stroke-dashoffset"));
    expect(start).toBeGreaterThan(0);
    writerFor("draw", [])?.(node, 1);
    expect(Number(node.marks[0]?.getAttribute("stroke-dashoffset"))).toBe(0);
  });

  it("sets a dash array equal to the stroke length it was given", () => {
    const node = nodeFrom("box a 10 10 40 20", "a");
    writerFor("draw", [])?.(node, 0.5);
    // A 40x20 rect has a 120-unit perimeter.
    expect(node.marks[0]?.getAttribute("stroke-dasharray")).toBe("120");
  });

  /**
   * Filled text has no stroke for a dash offset to reveal, so `draw` on it would leave the node
   * invisible for the whole animation — worse than not animating at all.
   */
  it("degrades to a fade on a mark with no measurable length", () => {
    const node = nodeFrom('txt t 80 92 "Rain peaks in July"', "t");
    expect(node.length).toBeNull();
    writerFor("draw", [])?.(node, 0.5);
    expect(node.marks[0]?.getAttribute("stroke-dashoffset")).toBeNull();
    expect(Number(node.marks[0]?.getAttribute("opacity"))).toBeGreaterThan(0);
  });
});

describe("type", () => {
  it("reveals by grapheme, never splitting a Devanagari cluster", () => {
    const node = nodeFrom('txt t 80 92 "कृषि"', "t");
    const seen = new Set<string>();
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      writerFor("type", [])?.(node, t);
      seen.add(node.marks[0]?.textContent ?? "");
    }
    // Every intermediate string is a whole-cluster prefix of the original.
    for (const text of seen) expect("कृषि".startsWith(text)).toBe(true);
    expect(seen.has("कृषि")).toBe(true);
  });

  it("remembers the full string, so a second frame does not reveal a prefix of a prefix", () => {
    const node = nodeFrom('txt t 80 92 "Hello"', "t");
    writerFor("type", [])?.(node, 0.2);
    writerFor("type", [])?.(node, 1);
    expect(node.marks[0]?.textContent).toBe("Hello");
  });
});

describe("hi and glow", () => {
  it("lifts a node to the end of its layer", () => {
    const { doc } = parseScene(
      {
        text: "S flat_vector en\ncirc a 20 20 5\ncirc b 80 80 5",
        preset: "flat_vector",
        lang: "en",
      },
      { complete: true, presets: PRESETS, langs: LANGS },
    );
    const result = render(document, doc, { preset: "flat_vector" });
    const node = result.nodes.get("a") as RenderedNode;
    writerFor("hi", [])?.(node, 1);
    const layer = node.marks[0]?.parentNode;
    expect(layer?.lastChild).toBe(node.marks[0]);
  });

  /**
   * The rev-5 review finding. `renderers/svg.ts` writes `stroke-width="var(--stroke-w)"` precisely
   * so a look-level restyle is a few root writes (E4, zero model calls). A literal number here would
   * freeze this node's weight against every later `S <preset>` line.
   */
  it("thickens the stroke through the VARIABLE, so a later restyle still moves it", () => {
    const node = nodeFrom("circ a 80 50 10", "a");
    writerFor("hi", [])?.(node, 1);
    expect(node.marks[0]?.getAttribute("stroke-width")).toContain("var(--stroke-w)");
  });

  it("never dims a glow to nothing, so the node cannot blink out", () => {
    const node = nodeFrom("circ a 80 50 10", "a");
    for (const t of [0, 0.5, 1]) {
      writerFor("glow", [])?.(node, t);
      expect(Number(node.marks[0]?.getAttribute("opacity"))).toBeGreaterThan(0.5);
    }
  });
});

describe("the shipped set", () => {
  const DEFERRED = ["morph", "count", "flow"];

  /** The split is enforced, not just documented: a 16th verb cannot appear on either side unseen. */
  it("plus the three deferred verbs equals every verb the grammar defines", () => {
    expect([...SHIPPED_VERBS, ...DEFERRED].sort()).toEqual([...VERBS.keys()].sort());
  });

  it("ships twelve of the fifteen", () => {
    expect(SHIPPED_VERBS).toHaveLength(12);
    expect(VERBS.size).toBe(15);
  });

  it("has a writer for every verb it claims to ship", () => {
    for (const name of SHIPPED_VERBS) {
      expect(writerFor(name, [1, 1]), `no writer for "${name}"`).not.toBeNull();
    }
  });

  it("has no writer for a deferred verb", () => {
    for (const name of DEFERRED) expect(writerFor(name, [1, 1])).toBeNull();
  });

  it("does not touch an element outside the node it was given", () => {
    const stranger = createSvg(document, "rect");
    const node = nodeFrom("circ a 80 50 10", "a");
    writerFor("spin", [])?.(node, 0.5);
    expect(stranger.getAttribute("transform")).toBeNull();
  });
});
