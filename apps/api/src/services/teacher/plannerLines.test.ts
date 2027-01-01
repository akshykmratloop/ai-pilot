import { DEFAULT_STYLE } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { parseLine } from "./plannerLines";

const STEP = {
  index: 1,
  title: "How a leaf eats",
  narration: "A leaf catches sunlight and makes food.",
  caption: "Sunlight in, sugar out",
  visualBrief: "A leaf with arrows for light, water and sugar",
  visualKind: "svg",
  style: "flat_vector",
  labels: ["sunlight", "water"],
};

const line = (over: Record<string, unknown> = {}) =>
  parseLine(JSON.stringify({ ...STEP, ...over }));

/**
 * The normaliser exists because `.catch()` erases its own evidence inside `safeParse`. Without
 * it the counters would measure our punctuation rather than the model's understanding, and a
 * style the model really did pick would be thrown away over a hyphen.
 */
describe("a near-miss style is rescued, not defaulted", () => {
  it("accepts the shapes a model actually writes", () => {
    for (const written of ["flat-vector", "Flat_Vector", "  flat_vector  ", "FLAT-VECTOR"]) {
      const parsed = line({ style: written });
      expect(parsed.kind, written).toBe("step");
      if (parsed.kind !== "step") continue;
      expect(parsed.step.style, written).toBe("flat_vector");
      // A rescue is not a failure, so nothing is counted against the prompt.
      expect(parsed.degraded, written).toEqual([]);
    }
  });

  it("counts a style it cannot rescue, and still keeps the step", () => {
    const parsed = line({ style: "watercolour_wash" });
    expect(parsed.kind).toBe("step");
    if (parsed.kind !== "step") return;
    expect(parsed.step.style).toBe(DEFAULT_STYLE);
    expect(parsed.step.title).toBe("How a leaf eats");
    expect(parsed.degraded).toEqual(["style"]);
  });

  it("does not count an omitted style, because leaving it out is allowed", () => {
    const { style, ...withoutStyle } = STEP;
    expect(style).toBe("flat_vector");
    const parsed = parseLine(JSON.stringify(withoutStyle));
    expect(parsed.kind).toBe("step");
    if (parsed.kind !== "step") return;
    expect(parsed.step.style).toBe(DEFAULT_STYLE);
    expect(parsed.degraded).toEqual([]);
  });

  it("counts a style of the wrong type", () => {
    const parsed = line({ style: 7 });
    expect(parsed.kind === "step" && parsed.degraded).toEqual(["style"]);
  });
});

/**
 * `labels` is `.max(8).catch([])`, and a catch on an array fires for the WHOLE array. Left to
 * the schema, one long label would empty the list and the visual prompt — told to label only
 * what the list names — would draw a picture with no labels at all.
 */
describe("a label list is trimmed rather than emptied", () => {
  it("drops the one over-long label and keeps the rest", () => {
    const parsed = line({ labels: ["sunlight", "x".repeat(40), "water"] });
    expect(parsed.kind).toBe("step");
    if (parsed.kind !== "step") return;
    expect(parsed.step.labels).toEqual(["sunlight", "water"]);
  });

  it("keeps the first eight rather than losing all nine", () => {
    const nine = Array.from({ length: 9 }, (_, i) => `part ${i}`);
    const parsed = line({ labels: nine });
    expect(parsed.kind === "step" && parsed.step.labels).toEqual(nine.slice(0, 8));
  });

  it("drops blanks without counting them", () => {
    const parsed = line({ labels: ["sunlight", "   ", "water"] });
    expect(parsed.kind).toBe("step");
    if (parsed.kind !== "step") return;
    expect(parsed.step.labels).toEqual(["sunlight", "water"]);
    expect(parsed.degraded).toEqual([]);
  });

  /**
   * Devanagari is why the bound is in graphemes. "प्रकाश संश्लेषण" is 15 visible characters and
   * 15 code points here, but conjunct-heavy words run well above one code point each, so a
   * code-unit count would reject Hindi labels that fit.
   */
  it("measures Hindi labels by what a reader sees", () => {
    const parsed = line({ labels: ["प्रकाश संश्लेषण", "क्लोरोफिल"] });
    expect(parsed.kind === "step" && parsed.step.labels).toEqual(["प्रकाश संश्लेषण", "क्लोरोफिल"]);
  });

  it("counts a list with a non-string entry, because that is a misunderstanding", () => {
    const parsed = line({ labels: ["sunlight", 7] });
    expect(parsed.kind).toBe("step");
    if (parsed.kind !== "step") return;
    expect(parsed.step.labels).toEqual(["sunlight"]);
    expect(parsed.degraded).toEqual(["labels"]);
  });
});

describe("normalising never costs a step", () => {
  it("keeps a step whose style and labels are both unusable", () => {
    const parsed = line({ style: "nope", labels: "not an array" });
    expect(parsed.kind).toBe("step");
    if (parsed.kind !== "step") return;
    expect(parsed.step.narration).toBe("A leaf catches sunlight and makes food.");
    expect([...parsed.degraded].sort()).toEqual(["labels", "style"]);
  });

  it("still classifies a genuinely broken line as a skip", () => {
    expect(parseLine("not json at all").kind).toBe("skip");
    expect(parseLine(JSON.stringify({ style: "doodle" })).kind).toBe("skip");
  });
});
