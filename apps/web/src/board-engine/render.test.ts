import { fontFloorPx } from "@/visual-runtime/audit";
import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { DRAWN_PRESETS } from "./presets/index";
import { DEFAULT_FONT_FLOOR_UNITS, render, restyle } from "./render";
import { BOUNDS } from "./sceneGraph";

const PRESETS = new Set([...DRAWN_PRESETS.map((preset) => preset.id), "whiteboard", "doodle"]);
const LANGS = new Set(["en", "hi"]);

function scene(text: string, preset = "flat_vector") {
  return parseScene(
    { text, preset, lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  ).doc;
}

function draw(text: string, options = {}) {
  return render(document, scene(text), options);
}

describe("the root", () => {
  it("carries §3.1's 160x100 viewBox", () => {
    expect(draw("S flat_vector en").root.getAttribute("viewBox")).toBe(
      `0 0 ${BOUNDS.canvasWidth} ${BOUNDS.canvasHeight}`,
    );
  });

  /** §3.1: layouts render below free objects, and document order IS paint order in SVG. */
  it("holds exactly two layers, the layout one first", () => {
    const layers = [...draw("S flat_vector en").root.children];
    expect(layers.map((layer) => layer.getAttribute("class"))).toEqual([
      "layer-layout",
      "layer-free",
    ]);
  });

  /**
   * Every preset-dependent value is a root custom property, which is what makes a look-level restyle
   * a few writes instead of a walk over every element (§2.3, E4).
   */
  it("carries the preset's values as custom properties", () => {
    const { root } = draw("S flat_vector en");
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
    expect(root.style.getPropertyValue("--label-size")).toBe("2.5px");
  });

  /**
   * The px suffix is load-bearing, not cosmetic: a unitless value substituted through `var()` into
   * `font-size` is invalid CSS, so it would be dropped and the label would inherit the document's
   * 16 px. jsdom computes no styles, so only the string can be checked here — slice 3's real-frame
   * test asserts the COMPUTED size, which is the assertion that would actually catch it.
   */
  it.each(["--stroke-w", "--label-size"])("gives %s a unit", (name) => {
    expect(draw("S flat_vector en").root.style.getPropertyValue(name)).toMatch(/^[\d.]+px$/);
  });

  it("never lets the label size fall below the floor", () => {
    const { root } = draw("S flat_vector en", { fontFloorUnits: 9 });
    expect(root.style.getPropertyValue("--label-size")).toBe("9px");
  });
});

describe("the default font floor", () => {
  /**
   * Pinned against its owner rather than restated. `visual-runtime/audit.ts:69-72` defines R4's
   * 14 / 18 / +2, and a second copy in the renderer would be a second definition with no test that
   * the two agree. At the 1280 px frame R4 measures at, the 160-unit canvas gives 8 px per unit.
   */
  it("is fontFloorPx('primary','hi') converted to units", () => {
    expect(DEFAULT_FONT_FLOOR_UNITS).toBe(fontFloorPx("primary", "hi") / 8);
  });

  it("is the stricter of the two defaults, so the gap errs toward legible text", () => {
    expect(DEFAULT_FONT_FLOOR_UNITS).toBeGreaterThan(fontFloorPx("primary", "en") / 8);
  });
});

describe("the opening preset follows one precedence rule (D8)", () => {
  const TRAILING = "S flat_vector en\nbox a 1 2 3 4\nS whiteboard";
  const UNKNOWN_HEADER = "S nosuch en\nbox a 1 2 3 4\nS whiteboard";
  const NO_HEADER = "box a 1 2 3 4\nS whiteboard";

  /** Tier 1: the producer's `BoardItem.style`, which `board.ts` promises the style control reads. */
  it.each([TRAILING, UNKNOWN_HEADER, NO_HEADER])("prefers options.preset", (text) => {
    const { root, fellBack } = draw(text, { preset: "anim_2d" });
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.8px");
    expect(fellBack).toBe(false);
  });

  /** Tier 2: the header — and ONLY the entry on line 1. */
  it("falls to the line-1 header when the producer gave none", () => {
    expect(draw(TRAILING).root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });

  /**
   * The case that broke the first draft's "read the first restyle entry" rule: `entries.ts:61-65`
   * pushes NO entry for an unrecognised header, so the trailing `S whiteboard` was the only one and
   * would have opened the frame in a preset the producer never asked for.
   */
  it("does not open in a later S when the header was unrecognised", () => {
    const { root } = draw(UNKNOWN_HEADER);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });

  it("falls to doc.preset when there is no header at all", () => {
    expect(draw(NO_HEADER).root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });

  /** A real style this renderer cannot draw gets a board, in a style the producer could have asked
   *  for — reported, never an exception. */
  it("falls back and says so for a style it does not draw", () => {
    const { fellBack, root } = draw("S flat_vector en", { preset: "doodle" });
    expect(fellBack).toBe(true);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });
});

describe("what is reported and what is not", () => {
  it("reports a command it cannot draw, with its line and reason", () => {
    const { unrendered } = draw('S flat_vector en\nchart rain bar 16 14 128 70 "Jun:160"');
    expect(unrendered).toEqual([{ line: 2, command: "chart", reason: "no_renderer" }]);
  });

  it("does not report a command it drew", () => {
    expect(draw("S flat_vector en\nbox a 1 2 3 4").unrendered).toEqual([]);
  });

  /** G5: folding a patch would show the end of an animation before it plays. */
  it.each([
    ["del a", "del"],
    ["clr", "clr"],
    ["mod a w=5", "mod"],
  ])("reports %s as needing a timeline", (line, op) => {
    const { unrendered } = draw(`S flat_vector en\nbox a 1 2 3 4\n${line}`);
    expect(unrendered).toContainEqual({ line: 3, command: op, reason: "needs_timeline" });
  });

  /** A verb is an instruction about time, so the slice with no time axis says nothing about it. */
  it("does not report a verb", () => {
    const { unrendered } = draw("S flat_vector en\ncirc leaf 40 40 10\npulse leaf ~2 loop");
    expect(unrendered).toEqual([]);
  });

  /** The host draws the caption outside the board, so it IS rendered — just not here. */
  it("neither draws nor reports cap", () => {
    const { root, unrendered } = draw('S flat_vector en\ncap "Water moves in a loop"');
    expect(unrendered).toEqual([]);
    expect(root.querySelectorAll("text")).toHaveLength(0);
  });
});

describe("order and placement", () => {
  it("appends free objects in declaration order", () => {
    const { root } = draw("S flat_vector en\nbox a 1 1 2 2\ncirc b 9 9 2\nbox c 5 5 2 2");
    const free = root.querySelector(".layer-free");
    expect([...(free?.children ?? [])].map((child) => child.tagName)).toEqual([
      "rect",
      "ellipse",
      "rect",
    ]);
  });

  it("draws an empty document as two empty layers, which R11 is what flags", () => {
    const { root } = draw("S flat_vector en");
    expect(root.querySelector(".layer-free")?.children).toHaveLength(0);
  });

  /**
   * The clamp's owner is `nodeFields.ts` via `entries.ts:116` — before `05b7829` this line passed
   * through untouched. The renderer does not re-clamp, and this pins that it does not need to.
   */
  it("receives coordinates already clamped to ±160", () => {
    const { root } = draw("S flat_vector en\nbox a 999 999 500 500");
    expect(root.querySelector("rect")?.getAttribute("x")).toBe("160");
  });

  /**
   * And the other half of that, stated honestly: the clamp bounds each NUMBER to ±160, not into the
   * 160x100 box, so an off-canvas y inside that range reaches the renderer and is drawn where it was
   * asked for. Placement is R1's concern and belongs to task 1.11's audit, not to a renderer that
   * would have to invent a layout to fix it.
   */
  it("draws an off-canvas y where it was asked for, leaving R1 to 1.11", () => {
    const { root } = draw("S flat_vector en\ncirc a 20 150 5");
    expect(root.querySelector("ellipse")?.getAttribute("cy")).toBe("150");
  });
});

describe("restyle is the zero-rebuild half of E4", () => {
  const SOURCE = 'S flat_vector en\ncirc a 20 50 10 "x" y\nbox b 60 20 20 20 "y" b\narr l a b "to"';

  it("changes only the root's custom properties", () => {
    const { root } = draw(SOURCE, { preset: "flat_vector" });
    const before = [...root.querySelectorAll("*")].map((element) => element.outerHTML);
    const ok = restyle(root, "anim_2d", 2);
    const after = [...root.querySelectorAll("*")].map((element) => element.outerHTML);
    expect(ok).toBe(true);
    expect(after).toEqual(before);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.8px");
    expect(root.style.getPropertyValue("--label-size")).toBe("2.75px");
  });

  it("reports a preset it cannot draw and keeps a usable board", () => {
    const { root } = draw(SOURCE);
    expect(restyle(root, "doodle", 2)).toBe(false);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });

  it("still honours the floor after a restyle", () => {
    const { root } = draw(SOURCE);
    restyle(root, "anim_2d", 9);
    expect(root.style.getPropertyValue("--label-size")).toBe("9px");
  });
});
