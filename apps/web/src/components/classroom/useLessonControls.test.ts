// @vitest-environment node
import { ANSWER_VISUAL_INDEX, strings } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { actions, classroomReducer, initialClassroomState } from "@/lib/classroom/reducer";
import { createTwoStepPlan, mockPlan } from "@/lib/classroom/useClassroom.testkit";
import { boardItem } from "@/test/board.testkit";
import { deriveLessonControls } from "./useLessonControls";

const TOPIC = "Photosynthesis";
/** The chrome's copy is an argument now; English is what every assertion below reads. */
const COPY = strings("en").classroom;

/** A state with the whole two-step plan delivered. */
function planned() {
  return classroomReducer(initialClassroomState(), actions.plan(createTwoStepPlan()));
}

describe("deriveLessonControls", () => {
  it("disables the chrome until a lesson exists", () => {
    const controls = deriveLessonControls(initialClassroomState(), TOPIC, COPY);
    expect(controls.disabled).toBe(true);
    expect(controls.canNext).toBe(false);
    expect(controls.canPrevious).toBe(false);
    expect(controls.step).toBeNull();
  });

  it("allows Previous only once the class has moved off step 0", () => {
    const first = planned();
    expect(deriveLessonControls(first, TOPIC, COPY).canPrevious).toBe(false);
    const second = classroomReducer(first, actions.goto(1));
    expect(deriveLessonControls(second, TOPIC, COPY).canPrevious).toBe(true);
  });

  /**
   * The clause nothing tested before this file existed, and the reason `canNext` is not just
   * `currentStep < lastStep`: while the planner is still streaming, the last step we know about
   * is not the last step there will be. Without `!planComplete` the student is stranded at the
   * end of a half-arrived plan.
   */
  it("keeps Next live at the last known step while the plan is still arriving", () => {
    const partial = classroomReducer(
      initialClassroomState(),
      actions.planStep(createTwoStepPlan().steps[0]!),
    );
    // The precondition, asserted on the state: one step known, more still coming.
    expect(partial.planComplete).toBe(false);
    const controls = deriveLessonControls(partial, TOPIC, COPY);
    expect(controls.lastStep).toBe(0);
    expect(controls.canNext).toBe(true);
  });

  it("stops Next at the last step once the plan is complete", () => {
    const atEnd = classroomReducer(planned(), actions.goto(1));
    const controls = deriveLessonControls(atEnd, TOPIC, COPY);
    expect(controls.lastStep).toBe(1);
    expect(controls.canNext).toBe(false);
  });

  it("puts an answer's picture on the stage ahead of the step's own", () => {
    let state = planned();
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: 0 })));
    const beforeAnswer = deriveLessonControls(state, TOPIC, COPY);
    expect(beforeAnswer.stageItem?.origin).toBe("plan");

    state = classroomReducer(state, actions.answer("Because of light", "Light", 0, true));
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: 0, origin: "talk" })));
    const afterAnswer = deriveLessonControls(state, TOPIC, COPY);
    expect(afterAnswer.stageItem?.origin).toBe("talk");
    expect(afterAnswer.stageCaption).toBe("Light");
  });

  /**
   * Task 1.3b's D6, asserted nowhere until now. An answer's picture marks under the sentinel
   * scope even though it stopped travelling under the sentinel index — `usePlayer` opens
   * `step:20`'s pair for it and `markQuery` pairs first-wins per scope, so marking it on the
   * step it sits after would close THAT step's pair with the answer's delta.
   */
  it("marks a talk-origin picture under the sentinel scope, and a plan step under its own", () => {
    let state = classroomReducer(planned(), actions.goto(1));
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: 1 })));
    expect(deriveLessonControls(state, TOPIC, COPY).stageIndex).toBe(1);

    state = classroomReducer(state, actions.answer("Because of light", "Light", 1, true));
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: 1, origin: "talk" })));
    expect(deriveLessonControls(state, TOPIC, COPY).stageIndex).toBe(ANSWER_VISUAL_INDEX);
  });

  it("writes the topic prop on the board before the lesson names itself", () => {
    const controls = deriveLessonControls(initialClassroomState(), TOPIC, COPY);
    // `state.topic` is still empty this early, so the prop is the only title there is.
    expect(controls.opening).toEqual({
      title: TOPIC,
      note: "Aria is getting the class ready.",
    });
  });

  it("writes the step's own title once a plan has arrived", () => {
    const controls = deriveLessonControls(planned(), TOPIC, COPY);
    expect(controls.opening?.title).toBe(mockPlan.steps[0]?.title);
    expect(controls.opening?.note).toBe("Aria is drawing this one.");
  });

  it("writes nothing while an answer's picture holds the board", () => {
    let state = classroomReducer(planned(), actions.answer("Because of light", "Light", 0, true));
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: 0, origin: "talk" })));
    expect(deriveLessonControls(state, TOPIC, COPY).opening).toBeNull();
  });
});
