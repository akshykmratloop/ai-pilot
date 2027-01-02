// @vitest-environment node
import { describe, expect, it } from "vitest";
import { boardItem } from "@/test/board.testkit";
import type { ClassroomState } from "./types";
import { actions, classroomReducer, initialClassroomState } from "./reducer";

/**
 * A stream that fails must not leave the board saying Aria is still drawing.
 *
 * Found by diagnosing the owner's live report — "i can hear the sound but the left explain side is
 * just loading". The cause of that session was a separate P0 (`87f836a`), but this is the defect
 * that HID it, and it outlives the fix: `error` and `request_failed` appended a teacher chat line
 * and never touched `visuals`, so every slot opened by `plan_step` stayed `pending`. A pending STEP
 * slot is not the boneyard skeleton — `useLessonControls` always supplies an opening, so
 * `BlackboardStage` draws the OpeningCard ("Aria is drawing this one." plus bobbing dots) forever,
 * while `usePlayer` keeps narrating because neither case changes `phase` away from "teaching".
 *
 * Requirement G5: no blank boards, no dead lessons.
 */

function stepAt(index: number) {
  return {
    index,
    title: `Step ${index}`,
    narration: `Narration ${index}`,
    caption: `Caption ${index}`,
    visualBrief: `Brief ${index}`,
    visualKind: "svg" as const,
    style: "flat_vector" as const,
    labels: [],
  };
}

/** A class that has been taught three steps and is still waiting for all three pictures. */
function teachingWithPendingSlots(): ClassroomState {
  let state = initialClassroomState();
  state = classroomReducer(state, actions.streamStarted());
  for (const index of [0, 1, 2]) {
    state = classroomReducer(state, actions.planStep(stepAt(index)));
  }
  return state;
}

function slotStates(state: ClassroomState): string[] {
  return [0, 1, 2].map((index) => state.visuals[index]?.state ?? "missing");
}

describe("a failed stream never leaves a step picture pending", () => {
  it("starts from three pending slots and a teaching phase", () => {
    const state = teachingWithPendingSlots();
    expect(slotStates(state)).toEqual(["pending", "pending", "pending"]);
    expect(state.lesson).not.toBeNull();
    expect(state.phase).toBe("teaching");
  });

  it.each([
    [
      "a server error on the lesson stream",
      () => actions.error("internal_error", "broke", "lesson"),
    ],
    [
      "a transport failure on the lesson stream",
      () => actions.requestFailed(new Error("x"), "broke", "internal_error", "lesson"),
    ],
    [
      "a failure on the language stream",
      () => actions.requestFailed(new Error("x"), "broke", "internal_error", "language"),
    ],
  ])("abandons every pending picture after %s", (_name, makeAction) => {
    const after = classroomReducer(teachingWithPendingSlots(), makeAction());
    expect(slotStates(after)).toEqual(["failed", "failed", "failed"]);
  });

  it("still tells the student what happened, and keeps teaching the words it already has", () => {
    const before = teachingWithPendingSlots();
    const after = classroomReducer(before, actions.error("internal_error", "broke", "lesson"));
    expect(after.chat.at(-1)?.text).toBe("broke");
    expect(after.phase).toBe("teaching");
  });

  /**
   * The case that forbids the simpler fix. `lessonStreamRef` and `answerStreamRef` are separate
   * (`useClassroom.ts:64-65`) and `run()` aborts only its own, so a question that fails says
   * nothing about the lesson stream — which may still be mid-flight and about to deliver exactly
   * these pictures. Without this test, a fix that blanks the board on ANY failure would pass.
   */
  it("leaves a live lesson's pictures alone when only a question failed", () => {
    const before = teachingWithPendingSlots();
    const after = classroomReducer(
      before,
      actions.requestFailed(new Error("x"), "question broke", "internal_error", "answer"),
    );
    expect(slotStates(after)).toEqual(["pending", "pending", "pending"]);
  });

  /** A picture that wins the race against the failure must still be shown. */
  it("lets a late picture overwrite an abandoned slot", () => {
    const failed = classroomReducer(
      teachingWithPendingSlots(),
      actions.error("internal_error", "broke", "lesson"),
    );
    const late = classroomReducer(failed, actions.boardItem(boardItem({ stepIndex: 1 })));
    expect(late.visuals[1]?.state).toBe("ready");
    expect(slotStates(late)).toEqual(["failed", "ready", "failed"]);
  });

  /**
   * The fourth path, and the only one that strands a picture on SUCCESS rather than on failure.
   *
   * Switching language aborts the in-flight lesson stream (`run()` aborts its own ref and the
   * aborted run returns silently, dispatching no `request_failed`), and `replanFrom` server-side
   * only draws the steps it rewrote. So a step BELOW the join whose picture was still drawing is
   * kept — correctly, the join exists to keep it — but nothing will ever fill it. Before this, the
   * student switched language and was left with "Aria is drawing this one" on an earlier step for
   * the rest of the class.
   */
  it("abandons a below-the-join picture that the language switch orphaned", () => {
    const before = teachingWithPendingSlots();
    const switched = classroomReducer(
      before,
      actions.plan({
        lessonId: "550e8400-e29b-41d4-a716-446655440000",
        topic: "Seasons",
        title: "Why seasons happen",
        summary: "A replacement class",
        steps: [0, 1, 2].map(stepAt),
        replacedFrom: 2,
      }),
    );
    // 0 and 1 were orphaned by the abort; 2 is being redrawn in the new language.
    expect(slotStates(switched)).toEqual(["failed", "failed", "pending"]);
  });

  /** With no lesson yet the student gets the full error screen, which is a different contract. */
  it("keeps the no-lesson path on the error phase", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.error("internal_error", "broke", "lesson"),
    );
    expect(state.phase).toBe("error");
    expect(state.error?.message).toBe("broke");
  });
});
