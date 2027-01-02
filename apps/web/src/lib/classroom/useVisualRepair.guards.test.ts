import type { BoardItem } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { initialClassroomState } from "./reducer";
import { repairTargetFor } from "./useVisualRepair";
import type { ClassroomLesson, ClassroomState, VisualSlot } from "./types";

/**
 * Why these are unit tests and not another render test.
 *
 * `ClassroomScreen.test.tsx` > "asks the API to redraw a picture that crashed in the browser" has
 * failed three times — once on CI, reporting `Number of calls: 1`, meaning the redraw was never sent
 * at all rather than sent too late. Which of the four preconditions refused it was unknowable,
 * because all four were two bare `return`s. The standing hypothesis is that `slot_not_ready` is
 * reachable; it was tried as a `useLayoutEffect` fix and **reverted unproven**, because inside one
 * `act` scope React may not have committed, in which case no ref strategy helps and the test cannot
 * tell a fix from a no-op. A pure function needs no commit, so it can settle what that test could not.
 */

const VISUAL_ID = "11111111-1111-4111-8111-111111111111";
const LESSON_ID = "22222222-2222-4222-8222-222222222222";

const ITEM: BoardItem = {
  visualId: VISUAL_ID,
  stepIndex: 0,
  origin: "plan",
  style: "flat_vector",
  lang: "en",
  body: {
    format: "scene",
    version: 1,
    preset: "flat_vector",
    lang: "en",
    text: "S flat_vector en",
    rev: 0,
  },
};

const LESSON: ClassroomLesson = { title: "Photosynthesis", steps: [] };

/** A state that would let a redraw through, so each case can break exactly one precondition. */
function readyState(overrides: Partial<ClassroomState> = {}): ClassroomState {
  return {
    ...initialClassroomState(),
    lessonId: LESSON_ID,
    lesson: LESSON,
    visuals: { 0: { state: "ready", item: ITEM } },
    ...overrides,
  };
}

const NONE = { has: () => false };
const BUSY = { has: () => true };

describe("repairTargetFor", () => {
  it("returns the picture when every precondition passes", () => {
    const target = repairTargetFor(readyState(), VISUAL_ID, NONE);
    expect(target).toMatchObject({ visualId: VISUAL_ID, lessonId: LESSON_ID, repaired: false });
  });

  it("names the absent lesson rather than returning silently", () => {
    expect(repairTargetFor(readyState({ lesson: null }), VISUAL_ID, NONE)).toBe("no_lesson");
    expect(repairTargetFor(readyState({ lessonId: null }), VISUAL_ID, NONE)).toBe("no_lesson");
  });

  it("names a picture that has not been drawn yet", () => {
    expect(repairTargetFor(readyState(), null, NONE)).toBe("no_visual");
  });

  it("names a redraw that is already in flight, so a double crash sends one request", () => {
    expect(repairTargetFor(readyState(), VISUAL_ID, BUSY)).toBe("in_flight");
  });

  /**
   * The hypothesis, made observable. A slot that is pending or failed — which is what a stale
   * `stateRef` would show — is now distinguishable from a slot that is simply absent.
   */
  it("names a slot that is not ready, for each way it can fail to be", () => {
    const cases: Array<[string, Record<number, VisualSlot>]> = [
      ["pending", { 0: { state: "pending", visualId: VISUAL_ID } }],
      ["failed", { 0: { state: "failed", visualId: VISUAL_ID } }],
      ["absent", {}],
      ["another picture", { 0: { state: "ready", item: { ...ITEM, visualId: LESSON_ID } } }],
    ];
    for (const [, visuals] of cases) {
      expect(repairTargetFor(readyState({ visuals }), VISUAL_ID, NONE)).toBe("slot_not_ready");
    }
  });

  it("reports a second crash as repairable-once, not as a refusal", () => {
    const visuals = { 0: { state: "ready", item: ITEM, repaired: true } as VisualSlot };
    expect(repairTargetFor(readyState({ visuals }), VISUAL_ID, NONE)).toMatchObject({
      repaired: true,
    });
  });

  /** Found by name, not index: an answer's picture carries the index of the step it sits after. */
  it("finds an answer's picture, which shares a step index with the step's own", () => {
    const answerId = "33333333-3333-4333-8333-333333333333";
    const state = readyState({
      answer: {
        ...(initialClassroomState().answer ?? {}),
        visual: { state: "ready", item: { ...ITEM, visualId: answerId, origin: "talk" } },
      } as ClassroomState["answer"],
    });
    expect(repairTargetFor(state, answerId, NONE)).toMatchObject({ visualId: answerId });
  });
});
