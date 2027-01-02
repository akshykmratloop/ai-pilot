import { fontFloorPx } from "@/visual-runtime/audit";
import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { DRAWN_PRESETS } from "./presets/index";
import { DEFAULT_FONT_FLOOR_UNITS, render, restyle } from "./render";
import { BOUNDS } from "./sceneGraph";

// Every preset this renderer draws, which since slice 2c includes the three sketch looks — they used
// to be listed here by hand as styles the parser accepts and the renderer does not.
const PRESETS = new Set(DRAWN_PRESETS.map((preset) => preset.id));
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
   * pushes NO entry for an unrecognised header, so the trailing `S whiteboard` is the only one and
   * would open the frame in a preset the producer never asked for.
   *
   * It is also the case that broke the SECOND draft, found in slice 2c. Until `doc.itemPreset`
   * existed, tier 3 read `doc.preset` — the EFFECTIVE preset, which a trailing `S` moves — so the
   * frame opened in `whiteboard` anyway, by the back door, and this test passed because `whiteboard`
   * was not a preset this renderer drew: `presetFor` fell back to `flat_vector`, `--stroke-w` was
   * `0.5px`, and the assertion measured the fallback rather than the rule. Drawing `whiteboard`
   * (0.7px) is what made the two distinguishable, which is why both fixtures now name it.
   */
  it("does not open in a later S when the header was unrecognised", () => {
    const { root, fellBack } = draw(UNKNOWN_HEADER);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
    expect(fellBack, "the opening preset was drawable, so nothing fell back").toBe(false);
  });

  it("falls to the producer's preset, not the effective one, when there is no header at all", () => {
    const { root, fellBack } = draw(NO_HEADER);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
    expect(fellBack).toBe(false);
  });

  /**
   * And the negative of all three, so "0.5px" is never again the answer to two different questions:
   * the trailing `S whiteboard` DOES reach the document as an entry and as `doc.preset`. The
   * renderer declining to open in it is a choice, not an absence.
   */
  it("still parses the trailing restyle it declines to open in", () => {
    const doc = scene(NO_HEADER);
    expect(doc.preset).toBe("whiteboard");
    expect(doc.itemPreset).toBe("flat_vector");
    expect(draw(NO_HEADER).unrendered).toContainEqual({
      line: 2,
      command: "restyle",
      reason: "needs_timeline",
    });
  });

  /** A real style this renderer cannot draw gets a board, in a style the producer could have asked
   *  for — reported, never an exception. */
  it("falls back and says so for a style it does not draw", () => {
    const { fellBack, root } = draw("S flat_vector en", { preset: "motion_graphics" });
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

describe("restyle is the zero-rebuild half of E4, where zero rebuilds is honest", () => {
  const SOURCE = 'S flat_vector en\ncirc a 20 50 10 "x" y\nbox b 60 20 20 20 "y" b\narr l a b "to"';

  it("changes only the root's custom properties between two flat looks", () => {
    const { root } = draw(SOURCE, { preset: "flat_vector" });
    const before = [...root.querySelectorAll("*")].map((element) => element.outerHTML);
    const outcome = restyle(root, "anim_2d", 2);
    const after = [...root.querySelectorAll("*")].map((element) => element.outerHTML);
    expect(outcome).toEqual({ mode: "variables", preset: "anim_2d" });
    expect(after).toEqual(before);
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.8px");
    expect(root.style.getPropertyValue("--label-size")).toBe("2.75px");
  });

  /**
   * The case slice 2c added, and the reason the return value stopped being a boolean.
   *
   * `doodle`'s wobble is baked into every `d` rough generated, so moving two root variables would
   * leave the picture straight-edged and report a successful restyle. Asserted by what was NOT
   * written: `--stroke-w` is still `flat_vector`'s `0.5px`, not `doodle`'s `0.9px`.
   */
  it("asks for a re-render when the target draws by hand, and writes nothing", () => {
    const { root } = draw(SOURCE, { preset: "flat_vector" });
    expect(restyle(root, "doodle", 2)).toEqual({ mode: "rerender", preset: "doodle" });
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
    expect(root.style.getPropertyValue("--preset")).toBe("flat_vector");
  });

  /**
   * Sketch → sketch is a re-render too, which is the half that is easy to get wrong: both presets
   * carry a `RoughStyle`, so a weights-only swap looks sufficient. D5 requires the three to differ in
   * `roughness`/`bowing`/`maxOffsetUnits`, and `renderers/rough.test.ts` asserts those produce
   * different path data — so a variable write here would show `doodle`'s weight on
   * `hand_drawn_sketch`'s strokes.
   */
  it("asks for a re-render between two sketch looks as well", () => {
    const { root } = draw(SOURCE, { preset: "hand_drawn_sketch" });
    expect(restyle(root, "doodle", 2)).toEqual({ mode: "rerender", preset: "doodle" });
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.6px");
  });

  it("reports a preset it cannot draw and keeps a usable board", () => {
    const { root } = draw(SOURCE);
    // `motion_graphics` is a catalog style no preset claims yet (`NOT_YET_DRAWN`); `__proto__` is the
    // id that is not a style at all. Both leave the board exactly as it was drawn.
    expect(restyle(root, "motion_graphics", 2)).toEqual({
      mode: "unknown",
      preset: "motion_graphics",
    });
    expect(restyle(root, "__proto__", 2)).toEqual({ mode: "unknown", preset: "__proto__" });
    expect(root.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });

  it("still honours the floor after a restyle", () => {
    const { root } = draw(SOURCE);
    restyle(root, "anim_2d", 9);
    expect(root.style.getPropertyValue("--label-size")).toBe("9px");
  });

  /**
   * `--preset` has to TRACK the restyle, not merely be written once at render time, because a second
   * restyle reads it to decide its own mode. Without the write in `restyle()` the board would be in
   * `anim_2d` while the root still said `flat_vector` — harmless between two flat looks and wrong the
   * moment the chain reaches a sketch preset.
   */
  it("records the look it moved to, so a second restyle starts from the right side", () => {
    const { root } = draw(SOURCE, { preset: "flat_vector" });
    restyle(root, "anim_2d", 2);
    expect(root.style.getPropertyValue("--preset")).toBe("anim_2d");
    expect(restyle(root, "whiteboard", 2)).toEqual({ mode: "rerender", preset: "whiteboard" });
    expect(root.style.getPropertyValue("--preset")).toBe("anim_2d");
  });

  /** A root this engine did not draw cannot be restyled by variables, however flat the target is. */
  it("re-renders rather than guessing when the root carries no preset at all", () => {
    const root = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    expect(restyle(root, "anim_2d", 2)).toEqual({ mode: "rerender", preset: "anim_2d" });
    expect(root.style.getPropertyValue("--stroke-w")).toBe("");
  });
});
