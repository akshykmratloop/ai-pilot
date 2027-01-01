// @vitest-environment node
import type { LessonPlan, LessonStep } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
import { actions, classroomReducer, initialClassroomState } from "./reducer";

/** The opener sends step 0 before the planner has written a title or any later step. */
const STEPS: LessonStep[] = [0, 1].map((index) => ({
  index,
  title: `Step ${index + 1}`,
  narration: `Narration ${index + 1}`,
  caption: `Caption ${index + 1}`,
  visualBrief: `Draw ${index + 1}`,
  visualKind: "svg" as const,
  style: "flat_vector" as const,
  labels: [],
}));

const [FIRST, SECOND] = STEPS as [LessonStep, LessonStep];

const PLAN: LessonPlan = {
  lessonId: "550e8400-e29b-41d4-a716-446655440000",
  topic: "Photosynthesis",
  title: "How Plants Make Food",
  summary: "Learn how plants convert sunlight into energy",
  steps: STEPS,
};

const READY = { state: "ready" as const, item: boardItem({ stepIndex: 0 }) };

const opened = () => classroomReducer(initialClassroomState(), actions.planStep(FIRST));

describe("classroomReducer - a lesson that arrives one step at a time", () => {
  it("starts teaching step 0 with no title and no finished plan", () => {
    const state = opened();
    expect(state.phase).toBe("teaching");
    expect(state.lesson).toEqual({ title: null, steps: [FIRST] });
    expect(state.planComplete).toBe(false);
    expect(state.visuals[0]).toEqual({ state: "pending", visualId: null });
  });

  it("keeps a picture that arrives before the plan", () => {
    const state = classroomReducer(initialClassroomState(), actions.boardItem(READY.item));
    expect(state.visuals[0]).toEqual(READY);
  });

  it("keeps a failed picture that arrives before the plan", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.boardItemFailed(VISUAL_IDS[0], 0, "plan", "generation failed"),
    );
    expect(state.visuals[0]).toEqual({ state: "failed", visualId: VISUAL_IDS[0] });
  });

  it("never rewrites a step it already knows", () => {
    const state = classroomReducer(
      opened(),
      actions.planStep({ ...FIRST, narration: "The planner's own wording" }),
    );
    expect(state.lesson?.steps).toEqual([FIRST]);
  });

  it("the plan does not reset a stored picture, the current step, or the chat", () => {
    let state = classroomReducer(opened(), actions.planStep(SECOND));
    state = classroomReducer(state, actions.goto(1));
    state = classroomReducer(state, actions.boardItem(READY.item));
    state = classroomReducer(state, actions.studentAsked("Why is it green?"));

    state = classroomReducer(state, actions.plan(PLAN));
    expect(state.planComplete).toBe(true);
    expect(state.lesson?.title).toBe(PLAN.title);
    expect(state.currentStep).toBe(1);
    expect(state.visuals[0]).toEqual(READY);
    expect(state.visuals[1]).toEqual({ state: "pending", visualId: null });
    expect(state.chat).toHaveLength(1);
  });

  it("does not finish the class when narration runs out of a partial lesson", () => {
    const state = classroomReducer(opened(), actions.next());
    expect(state.phase).toBe("teaching");
    expect(state.currentStep).toBe(0);
    expect(state.pendingAdvance).toBe(true);
  });

  it("resumes on the next step that arrives, so the narration fires again", () => {
    let state = classroomReducer(opened(), actions.next());
    state = classroomReducer(state, actions.planStep(SECOND));
    expect(state.currentStep).toBe(1);
    expect(state.pendingAdvance).toBe(false);
    expect(state.phase).toBe("teaching");
  });

  it("resumes on the step the finished plan brings with it", () => {
    let state = classroomReducer(opened(), actions.next());
    state = classroomReducer(state, actions.plan(PLAN));
    expect(state.currentStep).toBe(1);
    expect(state.pendingAdvance).toBe(false);
    expect(state.phase).toBe("teaching");
  });

  it("finishes when the plan confirms there is no further step", () => {
    let state = classroomReducer(opened(), actions.next());
    state = classroomReducer(state, actions.plan({ ...PLAN, steps: [FIRST] }));
    expect(state.phase).toBe("finished");
    expect(state.pendingAdvance).toBe(false);
  });

  it("clears a held advance when the student navigates", () => {
    const held = classroomReducer(opened(), actions.next());
    expect(classroomReducer(held, actions.goto(0)).pendingAdvance).toBe(false);
    expect(classroomReducer(held, actions.previous()).pendingAdvance).toBe(false);
    expect(classroomReducer(held, actions.reset()).pendingAdvance).toBe(false);
  });
});
