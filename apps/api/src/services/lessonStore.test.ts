import { LessonPlanSchema } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { PLAN_HEADER, PLAN_STEPS } from "../test/fixtures";
import { LessonNotFoundError, LessonStore } from "./lessonStore";

const plan = (id: string) =>
  LessonPlanSchema.parse({
    ...PLAN_HEADER,
    lessonId: id,
    topic: "Photosynthesis",
    steps: PLAN_STEPS.map((s, index) => ({ ...s, index })),
  });

const ID = (n: number) => `6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b${String(n).padStart(2, "0")}`;

describe("LessonStore", () => {
  it("stores and returns a lesson", () => {
    const store = new LessonStore(1000);
    store.save(plan(ID(1)), "primary", "en", "auto");
    expect(store.get(ID(1)).plan.title).toBe("How plants make food");
  });

  it("throws LessonNotFoundError for unknown and expired lessons", () => {
    let now = 0;
    const store = new LessonStore(1000, 10, () => now);
    store.save(plan(ID(1)), "primary", "en", "auto");
    now = 1001;
    expect(() => store.get(ID(1))).toThrow(LessonNotFoundError);
    expect(() => store.get(ID(2))).toThrow(LessonNotFoundError);
  });

  it("evicts the oldest lesson when full", () => {
    const store = new LessonStore(1000, 2);
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.save(plan(ID(2)), "primary", "en", "auto");
    store.save(plan(ID(3)), "primary", "en", "auto");
    expect(store.size).toBe(2);
    expect(() => store.get(ID(1))).toThrow(LessonNotFoundError);
  });

  it("keeps only the latest four exchanges and extends the ttl", () => {
    let now = 0;
    const store = new LessonStore(1000, 10, () => now);
    store.save(plan(ID(1)), "primary", "en", "auto");
    for (let i = 0; i < 6; i += 1) {
      now += 100;
      store.recordExchange(ID(1), {
        question: `q${i}`,
        answer: `a${i}`,
        caption: `c${i}`,
        visualBrief: null,
      });
    }
    const lesson = store.get(ID(1));
    expect(lesson.history.map((turn) => turn.question)).toEqual(["q2", "q3", "q4", "q5"]);
    expect(lesson.expiresAt).toBe(600 + 1000);
  });
});

/**
 * The style choice has to outlive the create call, or an explicit pick is silently lost the
 * moment the plan is saved and every later picture falls back to the default while the student
 * believes they chose something.
 */
describe("LessonStore and the style choice", () => {
  it("remembers an explicit choice", () => {
    const store = new LessonStore(1000);
    store.save(plan(ID(1)), "primary", "en", "whiteboard");
    expect(store.get(ID(1)).style).toBe("whiteboard");
  });

  it("remembers auto as auto, rather than resolving it early", () => {
    const store = new LessonStore(1000);
    store.save(plan(ID(1)), "primary", "en", "auto");
    // Resolving here would freeze one style for the whole lesson and defeat E3 (per step).
    expect(store.get(ID(1)).style).toBe("auto");
  });

  it("keeps the choice across a mid-class language switch", () => {
    const store = new LessonStore(1000);
    store.save(plan(ID(1)), "primary", "en", "isometric");
    store.replacePlan(ID(1), plan(ID(1)), "hi", 1);
    const stored = store.get(ID(1));
    expect(stored.lang).toBe("hi");
    // Changing language is not changing style; the re-planned steps must keep the look.
    expect(stored.style).toBe("isometric");
  });
});
