import { describe, it, expect } from "vitest";
import { ANSWER_VISUAL_INDEX } from "@aipilot/protocol";
import { classroomReducer, initialClassroomState, actions } from "./reducer";

const mockPlan = {
  lessonId: "550e8400-e29b-41d4-a716-446655440000",
  topic: "Photosynthesis",
  title: "How Plants Make Food",
  summary: "Learn how plants convert sunlight into energy",
  steps: [
    {
      index: 0,
      title: "Sunlight",
      narration: "Plants need sunlight",
      caption: "Sun provides energy",
      visualBrief: "Show the sun",
      visualKind: "svg" as const,
    },
    {
      index: 1,
      title: "Water",
      narration: "Plants need water",
      caption: "Water is important",
      visualBrief: "Show water",
      visualKind: "canvas" as const,
    },
  ],
};

describe("classroomReducer - state management", () => {
  it("initializes idle state", () => {
    const state = initialClassroomState();
    expect(state.phase).toBe("idle");
    expect(state.lesson).toBeNull();
    expect(state.chat).toHaveLength(0);
    expect(state.streaming).toBe(false);
  });

  it("transitions to teaching on plan", () => {
    const state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    expect(state.phase).toBe("teaching");
    expect(state.lesson).toEqual({ title: mockPlan.title, steps: mockPlan.steps });
    expect(state.planComplete).toBe(true);
    expect(state.currentStep).toBe(0);
    expect(Object.keys(state.visuals)).toHaveLength(2);
    expect(state.visuals[0]).toEqual({ state: "pending" });
    expect(state.visuals[1]).toEqual({ state: "pending" });
  });

  it("sets step_visual for lesson steps", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(
      state,
      actions.stepVisual(0, {
        state: "ready",
        visual: {
          stepIndex: 0,
          kind: "svg",
          html: "<svg></svg>",
        },
      }),
    );
    const visual = state.visuals[0];
    if (visual && "state" in visual) {
      expect(visual.state).toBe("ready");
    } else {
      expect.fail("Visual should be set");
    }
  });

  it("sets step_visual_failed for lesson steps", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.stepVisual(0, { state: "failed" }));
    const visual = state.visuals[0];
    if (visual && "state" in visual) {
      expect(visual.state).toBe("failed");
    } else {
      expect.fail("Visual should be set");
    }
  });

  it("sets answer.visual for ANSWER_VISUAL_INDEX", () => {
    let state = classroomReducer(
      initialClassroomState(),
      actions.answer("That is good", "Answer", null, true),
    );

    state = classroomReducer(
      state,
      actions.stepVisual(ANSWER_VISUAL_INDEX, {
        state: "ready",
        visual: {
          stepIndex: ANSWER_VISUAL_INDEX,
          kind: "svg",
          html: "<svg></svg>",
        },
      }),
    );

    expect(state.answer).not.toBeNull();
    if (state.answer) {
      expect(state.answer.visual?.state).toBe("ready");
    }
  });

  it("transitions to answering on answer action", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.answer("Here is the answer", "Answer title", 0, false),
    );
    expect(state.phase).toBe("answering");
    expect(state.answer?.narration).toBe("Here is the answer");
    expect(state.answer?.visual).toBeNull();
    expect(state.chat).toHaveLength(1);
    expect(state.chat[0]?.role).toBe("teacher");
  });

  it("sets answer.visual to pending when hasVisual is true", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.answer("Answer", "Title", null, true),
    );
    expect(state.answer?.visual?.state).toBe("pending");
  });

  it("handles done event", () => {
    let state = classroomReducer(initialClassroomState(), actions.streamStarted());
    expect(state.streaming).toBe(true);

    state = classroomReducer(state, actions.done());
    expect(state.streaming).toBe(false);
  });

  it("handles error before lesson", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.error("topic_not_allowed", "That topic is not allowed"),
    );
    expect(state.phase).toBe("error");
    expect(state.error?.code).toBe("topic_not_allowed");
    expect(state.error?.message).toBe("That topic is not allowed");
  });
});
