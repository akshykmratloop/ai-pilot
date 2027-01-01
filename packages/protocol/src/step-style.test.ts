import { describe, expect, it } from "vitest";
import { CreateLessonRequestSchema, DEFAULT_STYLE, LessonStepSchema } from "./index";

const step = (over: Record<string, unknown> = {}) => ({
  index: 0,
  title: "How a leaf eats",
  narration: "A leaf catches sunlight.",
  caption: "Sunlight in, sugar out",
  visualBrief: "A leaf with arrows for light, water and sugar",
  visualKind: "svg",
  style: "flat_vector",
  labels: ["sunlight", "water"],
  ...over,
});

/**
 * The whole reason `style` is `.catch()` and not a bare enum. A model that writes "flat-vector"
 * for "flat_vector" must cost us a style, never a teaching step: `plannerLines` treats any
 * non-length issue as a reason to skip the line, so a required enum would drop the step.
 */
describe("a step's style degrades instead of failing", () => {
  it("falls back to the default when the style is not in the catalog", () => {
    const parsed = LessonStepSchema.parse(step({ style: "flat-vector" }));
    expect(parsed.style).toBe(DEFAULT_STYLE);
    expect(parsed.title).toBe("How a leaf eats");
  });

  it("keeps the whole step when the style is missing entirely", () => {
    const { style, ...withoutStyle } = step();
    expect(style).toBe("flat_vector");
    const parsed = LessonStepSchema.parse(withoutStyle);
    expect(parsed.style).toBe(DEFAULT_STYLE);
    expect(parsed.narration).toBe("A leaf catches sunlight.");
  });

  it("never reports a style problem as a parse failure", () => {
    for (const bad of ["", "FLAT_VECTOR", 7, null, {}]) {
      expect(LessonStepSchema.safeParse(step({ style: bad })).success, `${bad}`).toBe(true);
    }
  });

  it("keeps a real style untouched", () => {
    expect(LessonStepSchema.parse(step({ style: "doodle" })).style).toBe("doodle");
  });
});

/**
 * `labels` is an array, and `.catch` on an array fires for the WHOLE array on any one bad entry.
 * These tests pin that, because it is the reason `plannerLines` has to trim and truncate before
 * parsing rather than leaning on the catch: a prompt told to label only what is listed would
 * otherwise draw a picture with no labels at all.
 */
describe("a step's labels degrade as a list, not per entry", () => {
  it("keeps a good list as written", () => {
    expect(LessonStepSchema.parse(step()).labels).toEqual(["sunlight", "water"]);
  });

  it("defaults to empty when absent", () => {
    const { labels, ...withoutLabels } = step();
    expect(labels).toHaveLength(2);
    expect(LessonStepSchema.parse(withoutLabels).labels).toEqual([]);
  });

  it("drops EVERY label when one is too long, which is why the caller must trim first", () => {
    const parsed = LessonStepSchema.parse(step({ labels: ["sunlight", "x".repeat(29)] }));
    expect(parsed.labels).toEqual([]);
  });

  it("drops every label when there are more than eight, for the same reason", () => {
    const nine = Array.from({ length: 9 }, (_, i) => `part ${i}`);
    expect(LessonStepSchema.parse(step({ labels: nine })).labels).toEqual([]);
    const eight = nine.slice(0, 8);
    expect(LessonStepSchema.parse(step({ labels: eight })).labels).toEqual(eight);
  });
});

describe("a lesson's style choice", () => {
  it("defaults to auto, so the AI picks per step unless the student says otherwise", () => {
    expect(CreateLessonRequestSchema.parse({ topic: "Photosynthesis" }).style).toBe("auto");
  });

  it("accepts an explicit style and refuses one that does not exist", () => {
    const picked = CreateLessonRequestSchema.safeParse({ topic: "Leaves", style: "isometric" });
    expect(picked.success && picked.data.style).toBe("isometric");
    expect(CreateLessonRequestSchema.safeParse({ topic: "Leaves", style: "nope" }).success).toBe(
      false,
    );
  });

  /**
   * Unlike the step, the REQUEST rejects a bad style. A step's style comes from a model mid-plan
   * and must not cost a teaching beat; a request's comes from our own client, where a value the
   * catalog does not contain is a bug worth hearing about at the boundary.
   */
  it("is strict where the step is forgiving, because the sender is ours", () => {
    expect(LessonStepSchema.safeParse(step({ style: "nope" })).success).toBe(true);
    expect(CreateLessonRequestSchema.safeParse({ topic: "Leaves", style: "nope" }).success).toBe(
      false,
    );
  });
});
