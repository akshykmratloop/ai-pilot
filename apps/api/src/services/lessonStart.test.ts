import type { LessonStep } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { assemblePlan } from "./lessonStart";

const LESSON_ID = "11111111-2222-4333-8444-555555555555";

const step = (index: number, title: string): LessonStep => ({
  index,
  title,
  narration: `Narration for ${title}.`,
  caption: title,
  visualBrief: `Draw ${title}`,
  visualKind: "svg",
  style: "flat_vector",
  labels: [],
});

const HEADER = { title: "A class", summary: "A summary." };

describe("assemblePlan", () => {
  it("puts the opener at index 0 and keeps the planner's order after it", () => {
    const plan = assemblePlan(
      LESSON_ID,
      "Photosynthesis",
      step(0, "Opening"),
      [step(1, "Second"), step(2, "Third")],
      HEADER,
    );

    expect(plan.steps.map((s) => s.title)).toEqual(["Opening", "Second", "Third"]);
    expect(plan.steps.map((s) => s.index)).toEqual([0, 1, 2]);
    expect(plan.title).toBe("A class");
  });

  it("keeps the lesson id and topic it was given", () => {
    const plan = assemblePlan(
      LESSON_ID,
      "Photosynthesis",
      step(0, "Opening"),
      [step(1, "Second")],
      HEADER,
    );

    expect(plan.lessonId).toBe(LESSON_ID);
    expect(plan.topic).toBe("Photosynthesis");
  });

  /**
   * A plan needs a title and a summary, and a stream that wrote no usable header line still
   * has to produce a parseable `LessonPlan`. The opener's own words are real text about this
   * class; an empty string would pass the schema and tell the student nothing.
   */
  it("falls back to the opener's own words when the planner wrote no header", () => {
    const plan = assemblePlan(
      LESSON_ID,
      "Photosynthesis",
      step(0, "Opening"),
      [step(1, "Second")],
      null,
    );

    expect(plan.title).toBe("Opening");
    expect(plan.summary).toBe("Opening");
  });

  /** opener + 1 planner step is the smallest real class `steps.min(2)` allows. */
  it("rejects a plan with nothing but the opener", () => {
    expect(() =>
      assemblePlan(LESSON_ID, "Photosynthesis", step(0, "Opening"), [], HEADER),
    ).toThrow();
  });
});
