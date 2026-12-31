import type { LessonPlan, LessonStep } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { planLesson } from "./teacher/planner";
import { reconcile } from "./lessonStart";

const LESSON_ID = "11111111-2222-4333-8444-555555555555";

const step = (index: number, title: string): LessonStep => ({
  index,
  title,
  narration: `Narration for ${title}.`,
  caption: title,
  visualBrief: `Draw ${title}`,
  visualKind: "svg",
});

const plannerReturning = (steps: readonly LessonStep[]) =>
  new FakeLlmProvider(() => ({
    title: "A class",
    summary: "A summary.",
    steps,
  }));

const planWith = (steps: readonly LessonStep[]): Promise<LessonPlan> =>
  planLesson(plannerReturning(steps), LESSON_ID, "Photosynthesis", "primary");

describe("planLesson step-0 suppression", () => {
  /**
   * The ordering subtlety this rule exists for. Indices are renumbered positionally, so a
   * "drop index 0" check applied AFTER that renumbering would delete the planner's first
   * real step on every single lesson. It must read the index the model itself reported.
   */
  it("drops the line the model numbered 0, because step 0 belongs to the opener", async () => {
    const plan = await planWith([
      step(0, "My own opening"),
      step(1, "Real one"),
      step(2, "Real two"),
    ]);

    expect(plan.steps.map((s) => s.title)).toEqual(["Real one", "Real two"]);
    expect(plan.steps.map((s) => s.index)).toEqual([1, 2]);
  });

  it("keeps every step when the model numbered none of them 0", async () => {
    const plan = await planWith([
      step(11, "Real one"),
      step(12, "Real two"),
      step(13, "Real three"),
    ]);

    expect(plan.steps.map((s) => s.title)).toEqual(["Real one", "Real two", "Real three"]);
    // Renumbered from 1, leaving index 0 free for the opener.
    expect(plan.steps.map((s) => s.index)).toEqual([1, 2, 3]);
  });
});

describe("reconcile", () => {
  it("puts the opener at index 0 and keeps the planner's order after it", async () => {
    const planned = await planWith([step(5, "Second"), step(6, "Third")]);
    const plan = reconcile(step(0, "Opening"), planned);

    expect(plan.steps.map((s) => s.title)).toEqual(["Opening", "Second", "Third"]);
    expect(plan.steps.map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it("keeps the lesson id and topic the planner was given", async () => {
    const planned = await planWith([step(1, "Second"), step(2, "Third")]);
    const plan = reconcile(step(0, "Opening"), planned);

    expect(plan.lessonId).toBe(LESSON_ID);
    expect(plan.topic).toBe("Photosynthesis");
  });
});
