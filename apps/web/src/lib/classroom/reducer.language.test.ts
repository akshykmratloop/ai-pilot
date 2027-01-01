// @vitest-environment node
import type { LessonPlan } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { boardItem } from "@/test/board.testkit";
import { actions, classroomReducer, initialClassroomState } from "./reducer";
import type { ClassroomState } from "./types";

/**
 * What a replacement plan does to the state a class is standing in (C4, client half).
 *
 * The rules here are all about what must NOT change. A replacement plan arriving through the
 * ordinary `plan` path would otherwise look exactly like a fresh one, and the student would lose
 * the pictures behind them and any mark of which language they were taught in.
 */

const step = (index: number, title: string) => ({
  index,
  title,
  narration: `Narration ${index}`,
  caption: `Caption ${index}`,
  visualBrief: `Brief ${index}`,
  visualKind: "svg" as const,
  style: "flat_vector" as const,
  labels: [],
});

const LESSON_ID = "11111111-2222-4333-8444-555555555555";

const plan = (over: Partial<LessonPlan> = {}): LessonPlan => ({
  lessonId: LESSON_ID,
  topic: "Photosynthesis",
  title: "How plants make food",
  summary: "Plants turn light into sugar.",
  steps: [step(0, "Sunlight"), step(1, "Leaf"), step(2, "Sugar")],
  ...over,
});

/** A class two steps in, with a finished picture on every step. */
function taught(): ClassroomState {
  let state = classroomReducer(
    initialClassroomState(),
    actions.planStarted(LESSON_ID, "Photosynthesis", "primary", "en"),
  );
  state = classroomReducer(state, actions.plan(plan()));
  for (const index of [0, 1, 2]) {
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: index })));
  }
  return classroomReducer(state, actions.goto(1));
}

describe("the language a class is being taught in", () => {
  it("comes from the server, not from the picker", () => {
    // A resumed lesson is in the language it was taught in, whatever the cookie says.
    const state = classroomReducer(
      initialClassroomState(),
      actions.planStarted(LESSON_ID, "Photosynthesis", "primary", "hi"),
    );
    expect(state.lang).toBe("hi");
    expect(state.langChip).toBeNull();
  });

  it("is not chipped by a first plan", () => {
    const state = classroomReducer(taught(), actions.plan(plan()));
    expect(state.langChip).toBeNull();
  });
});

describe("a replacement plan", () => {
  const replacement = plan({
    steps: [step(0, "Sunlight"), step(1, "पत्ती"), step(2, "शर्करा")],
    lang: "hi",
    replacedFrom: 1,
    title: "पौधे भोजन कैसे बनाते हैं",
  });

  it("records where the join is and what the class was in before it", () => {
    const state = classroomReducer(taught(), actions.plan(replacement));
    expect(state.lang).toBe("hi");
    expect(state.langChip).toEqual({ fromStepIndex: 1, previousLang: "en" });
  });

  /**
   * The picture on a taught step illustrates words the student actually heard. Redrawing it would
   * replace something they can still scroll back to; the server does not even send one.
   */
  it("keeps the picture on every step below the join", () => {
    const before = taught();
    const state = classroomReducer(before, actions.plan(replacement));
    expect(state.visuals[0]).toEqual(before.visuals[0]);
    expect(state.visuals[0]?.state).toBe("ready");
  });

  /**
   * And drops the ones at and above it. Those steps have new narration, so the old picture now
   * illustrates something nobody is saying — a stale diagram under new words is worse than a
   * spinner, because it reads as correct.
   */
  it("puts every replaced step back to pending", () => {
    const state = classroomReducer(taught(), actions.plan(replacement));
    expect(state.visuals[1]).toEqual({ state: "pending", visualId: null });
    expect(state.visuals[2]).toEqual({ state: "pending", visualId: null });
  });

  it("leaves the student standing where they were", () => {
    const state = classroomReducer(taught(), actions.plan(replacement));
    expect(state.currentStep).toBe(1);
    expect(state.lesson?.steps[1]?.title).toBe("पत्ती");
    expect(state.lesson?.steps[0]?.title).toBe("Sunlight");
  });

  it("does not chip a switch that did not change the language", () => {
    // The server answers a same-language request with `done` alone, but a stale or replayed
    // plan must not produce a chip saying "taught in English" on an English class.
    const state = classroomReducer(taught(), actions.plan(plan({ replacedFrom: 1, lang: "en" })));
    expect(state.langChip).toBeNull();
  });
});
