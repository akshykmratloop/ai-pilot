import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { render } from "./render";
import { writerFor } from "./tween/verbs";

/**
 * The render path touches nothing that a DETACHED element refuses to answer.
 *
 * This file is the regression for the worst defect this engine has had, and it is worth stating
 * plainly because every guard in the repo missed it. `renderNode.ts` called `getTotalLength()` while
 * building each node, which in Chromium throws
 * `InvalidStateError: This element is non-rendered element` for anything not in a rendered tree —
 * and `render()` builds the entire `<svg>` before the frame appends it, so NOTHING is ever attached
 * at that moment. jsdom implements no SVG geometry at all, so all 2,499 unit tests passed, the
 * bundle test passed, and every board in a real browser was blank for three commits.
 *
 * jsdom cannot reproduce the browser's throw on its own, so the throw is INJECTED: the prototype is
 * given a `getTotalLength` that fails exactly as Chromium's does. That turns a browser-only fault
 * into something a two-second test can see, which is what this engine needed and did not have.
 *
 * The browser half — that a board actually draws — is `e2e/board.spec.ts` and `e2e/scene.spec.ts`.
 */

const PRESETS = new Set(["flat_vector", "anim_2d", "hand_drawn_sketch"]);
const LANGS = new Set(["en", "hi"]);

const SCENE = `S flat_vector en
circ core 80 50 30
box frame 20 20 120 60 "" d
txt note 80 92 "hello"
line edge 10 10 90 90
draw edge ~1`;

/** Chromium's own message, so a reader can match this to the error they saw. */
function nonRendered(): never {
  const failure = new Error(
    "Failed to execute 'getTotalLength' on 'SVGGeometryElement': This element is non-rendered element.",
  );
  failure.name = "InvalidStateError";
  throw failure;
}

/** Installs the throwing measurement for one test and removes it again. */
function withHostileGeometry(body: () => void): void {
  const prototype = globalThis.SVGElement.prototype as SVGElement & {
    getTotalLength?: () => number;
  };
  const had = Object.prototype.hasOwnProperty.call(prototype, "getTotalLength");
  prototype.getTotalLength = nonRendered;
  try {
    body();
  } finally {
    if (!had) delete prototype.getTotalLength;
  }
}

function draw(preset = "flat_vector") {
  const { doc } = parseScene(
    { text: SCENE, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  return render(document, doc, { preset });
}

describe("rendering a scene whose elements are not in a rendered tree", () => {
  it("does not measure anything the host refuses to measure", () => {
    withHostileGeometry(() => {
      const result = draw();
      expect(result.root.querySelectorAll("svg > g > *").length).toBeGreaterThanOrEqual(4);
      expect(result.unrendered).toEqual([]);
    });
  });

  it("still gives a stroked node a length, from its declared geometry", () => {
    withHostileGeometry(() => {
      const length = draw().nodes.get("edge")?.length;
      // The `line`'s own declared length: two points, so the estimate is exact here.
      expect(length).toBeCloseTo(Math.hypot(80, 80), 5);
    });
  });

  /**
   * The same guarantee for RS, which is not inherited and had to be checked.
   *
   * rough's generator is DOM-free by construction — that is why D1 vendors it instead of
   * `rough.svg()` — but the wrapper around it is not obviously so: `sketchMarks` builds real `<path>`
   * elements, and `renderNode.ts` then reads `baseTransform` back off one of them. Neither
   * measures, and a sketched mark carries no transform at all, so the whole path stays inside what a
   * detached element will answer. Asserted rather than reasoned about, because the defect this file
   * exists for was also obviously-fine right up until a real browser ran it.
   *
   * `length` matters most here: it is estimated from the DOCUMENT's numbers, so a sketched `line`
   * still reveals against its declared diagonal rather than against the wobble rough gave it.
   */
  it("sketches without measuring anything either", () => {
    withHostileGeometry(() => {
      const result = draw("hand_drawn_sketch");
      expect(result.unrendered).toEqual([]);
      expect(result.repairs).toEqual([]);
      const edge = result.nodes.get("edge");
      expect(edge?.marks[0]?.tagName).toBe("path");
      expect(edge?.baseTransform).toBeNull();
      expect(edge?.length).toBeCloseTo(Math.hypot(80, 80), 5);
    });
  });
});

describe("draw at tick time", () => {
  it("falls back to the declared length when the host throws", () => {
    withHostileGeometry(() => {
      const node = draw().nodes.get("edge");
      expect(node).toBeDefined();
      if (!node) return;
      writerFor("draw", [])?.(node, 0);
      // A dash array at all means the reveal ran rather than degrading to a fade.
      expect(node.marks[0]?.getAttribute("stroke-dasharray")).not.toBeNull();
      expect(node.marks[0]?.getAttribute("stroke-dashoffset")).not.toBeNull();
    });
  });

  it("prefers the host's measurement when it answers", () => {
    // The case the estimate cannot cover: a stencil is path data in a unit box, so only the host
    // knows its perimeter. Here the whole engine is measurable, and 500 is unmistakably not an
    // estimate of an 80×80 diagonal.
    const node = draw().nodes.get("edge");
    expect(node).toBeDefined();
    if (!node) return;
    const mark = node.marks[0] as (SVGElement & { getTotalLength?: () => number }) | undefined;
    if (mark) mark.getTotalLength = () => 500;
    writerFor("draw", [])?.(node, 0);
    expect(mark?.getAttribute("stroke-dasharray")).toBe("500");
  });
});
