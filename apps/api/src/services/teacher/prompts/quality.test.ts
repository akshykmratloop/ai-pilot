import { STYLE_CATALOG, type LangCode, type LessonStep, type Level } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { VISUAL_SYSTEM, runtimeErrorPrompt, visualPrompt } from "./visual";

/**
 * The picture-quality floor (K4).
 *
 * Only 2 of 18 graded pictures were good; the rest had 6–7 px text, clipped labels or labels
 * over each other. These tests pin the three things the prompt now says about that, because a
 * floor the prompt stops mentioning fails silently — the pictures just get worse.
 */

function step(overrides: Partial<LessonStep> = {}): LessonStep {
  return {
    index: 0,
    title: "How a leaf works",
    narration: "A leaf catches sunlight.",
    caption: "Sunlight becomes food",
    visualBrief: "A leaf with arrows for sunlight, water and carbon dioxide",
    visualKind: "svg",
    style: "flat_vector",
    labels: [],
    ...overrides,
  };
}

const build = (level: Level, lang: LangCode, overrides: Partial<LessonStep> = {}) =>
  visualPrompt("Photosynthesis", level, lang, step(overrides));

describe("the svg coordinate system is fixed, so a size in units means something", () => {
  /**
   * 900, not 1000: the shipped stage is 16:9 (`BlackboardStage` is `aspect-video`). The old
   * contract said "usually 16:10", which is why a font size in units could not be turned into
   * pixels at all — and a floor that cannot be converted cannot be obeyed.
   */
  it("pins the viewBox and the letterboxing rule", () => {
    const prompt = build("primary", "en");
    expect(prompt).toContain('viewBox="0 0 1600 900"');
    expect(prompt).toContain('preserveAspectRatio="xMidYMid meet"');
  });

  it("no longer claims the frame is 16:10", () => {
    expect(VISUAL_SYSTEM).not.toContain("16:10");
    expect(VISUAL_SYSTEM).toContain("16:9");
  });

  /** Canvas has no viewBox, so it is told to scale from the same design space. */
  it("gives the canvas path the same design space", () => {
    expect(build("primary", "en", { visualKind: "canvas" })).toContain("1600x900");
  });
});

describe("the smallest-text floor", () => {
  /**
   * Three statements of one number, on purpose: units for the model to use directly, a percentage
   * that survives a viewBox change, and the `min()` rule that is the actual definition — with
   * `xMidYMid meet` the scale is `min(W/1600, H/900)`, so HEIGHT binds on a wide box. Deriving
   * from width alone gave 26 units and would have shipped ~10 px text while claiming 14.
   */
  it.each([
    ["primary", "en", 30],
    ["middle", "en", 30],
    ["senior", "en", 30],
    // Six-to-eight-year-olds read bigger text, per R4's 18 px rule.
    ["early", "en", 38],
    // Devanagari needs more height for matras and conjuncts than Latin at the same nominal size.
    ["primary", "hi", 35],
    ["early", "hi", 43],
  ] as const)("states %s/%s as %i units, a percentage and the min() rule", (level, lang, units) => {
    const prompt = build(level, lang);
    expect(prompt).toContain(`Smallest text: ${units} viewBox units`);
    expect(prompt).toContain(`${((units / 1600) * 100).toFixed(2)} percent of the viewBox width`);
    expect(prompt).toContain("min(frameWidth / 1600, frameHeight / 900)");
    // The px figure the whole derivation exists to protect.
    expect(prompt).toContain("never fall below 14");
  });

  /** The floor is only a floor if the answer to "it does not fit" is fewer labels, not smaller. */
  it("tells the model that not fitting means too many labels", () => {
    expect(VISUAL_SYSTEM).toContain("too many labels, not smaller text");
  });
});

describe("labels are a closed list, because R7 audits them as one", () => {
  it("lists the exact labels and forbids any others", () => {
    const prompt = build("primary", "hi", { labels: ["सूरज", "पत्ती"] });
    expect(prompt).toContain("exactly these 2 and no others");
    expect(prompt).toContain("- सूरज");
    expect(prompt).toContain("- पत्ती");
  });

  /** Silence used to mean "invent some", which is how an English label reaches a Hindi lesson. */
  it("says none rather than nothing when the step has no labels", () => {
    expect(build("primary", "en")).toContain("Labels: none");
  });

  it("states the rule once in the contract too", () => {
    expect(VISUAL_SYSTEM).toContain("only the labels listed with the step");
  });
});

describe("Devanagari on the three path (C3)", () => {
  /**
   * Five styles still reach `three` in Phase 1, and these are failures of TECHNIQUE: TextGeometry
   * has no Devanagari glyphs, and splitting a string by code unit detaches matras — both give a
   * picture that looks drawn and reads as nonsense to the one student who can read it.
   */
  it("forbids TextGeometry and per-character positioning", () => {
    const prompt = build("primary", "hi", { visualKind: "three" });
    expect(prompt).toContain("Never TextGeometry or FontLoader");
    expect(prompt).toContain("CanvasTexture sprite or a CSS2D/HTML overlay");
    expect(prompt).toContain("Never split a label into characters");
    expect(prompt).toContain("document.fonts.ready");
  });

  /** The rules travel with the technique, so an English three lesson gets them as well. */
  it("gives them on the English three path too", () => {
    expect(build("primary", "en", { visualKind: "three" })).toContain("Never TextGeometry");
  });
});

describe("a repair redraws in the picture's own style", () => {
  /**
   * This was MISSING until the restyle path made it visible. `generateVisual` stamps
   * `style: step.style` on the item it returns, so a repaired picture carried a style it had
   * never been told to draw in — and after a restyle the chosen look was lost on the first crash
   * while the item went on claiming it.
   */
  it("carries the art direction and the floor into the crash prompt", () => {
    const prompt = runtimeErrorPrompt(
      "Photosynthesis",
      "primary",
      "en",
      step({ style: "doodle" }),
      "ReferenceError: x",
    );
    expect(prompt).toContain(STYLE_CATALOG.doodle.direction);
    expect(prompt).toContain(STYLE_CATALOG.doodle.label.en);
    expect(prompt).toContain("Smallest text: 30 viewBox units");
  });
});

describe("the contract stays compact (S4b)", () => {
  /**
   * "Under 300 lines" was an invitation: the measured pictures averaged ~2,800 output tokens,
   * and output tokens are most of the 15–31 s a picture took. The 1a speed exit depends on this
   * number, so it is pinned rather than left to drift back up.
   */
  it("asks for 150 lines, not 300", () => {
    expect(VISUAL_SYSTEM).toContain("under 150 lines");
    expect(VISUAL_SYSTEM).not.toContain("300 lines");
  });
});
