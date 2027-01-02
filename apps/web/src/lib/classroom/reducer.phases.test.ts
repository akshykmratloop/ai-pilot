// @vitest-environment node
import { describe, it, expect } from "vitest";
import { classroomReducer, initialClassroomState, actions } from "./reducer";

const plan = {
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
      style: "flat_vector" as const,
      labels: [],
    },
  ],
};

const teaching = () => classroomReducer(initialClassroomState(), actions.plan(plan));

describe("classroomReducer - phases", () => {
  it("enters planning when the first stream starts", () => {
    const state = classroomReducer(initialClassroomState(), actions.streamStarted());
    expect(state.phase).toBe("planning");
    expect(state.streaming).toBe(true);
  });

  // The board needs the topic one tick after Start, long before the plan exists.
  it("records the lesson id, topic and level from plan_started while still planning", () => {
    const started = classroomReducer(initialClassroomState(), actions.streamStarted());
    const state = classroomReducer(
      started,
      actions.planStarted(plan.lessonId, "Photosynthesis", "middle", "en"),
    );
    expect(state.lessonId).toBe(plan.lessonId);
    expect(state.topic).toBe("Photosynthesis");
    expect(state.level).toBe("middle");
    expect(state.phase).toBe("planning");
    expect(state.lesson).toBeNull();
  });

  it("keeps the current phase when a question stream starts", () => {
    const state = classroomReducer(teaching(), actions.streamStarted());
    expect(state.phase).toBe("teaching");
  });

  it("shows the error phase when the first request fails", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.requestFailed(
        new Error("x"),
        "The teacher is unavailable.",
        "provider_unavailable",
        "lesson",
      ),
    );
    expect(state.phase).toBe("error");
    expect(state.error).toEqual({
      code: "provider_unavailable",
      message: "The teacher is unavailable.",
    });
  });

  it("shows the error phase for a stream error before any plan", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.error("topic_not_allowed", "Pick a different topic.", "lesson"),
    );
    expect(state.phase).toBe("error");
    expect(state.error?.code).toBe("topic_not_allowed");
  });

  it("moves to answering when the student asks", () => {
    const state = classroomReducer(teaching(), actions.studentAsked("Why is the sky blue?"));
    expect(state.phase).toBe("answering");
    expect(state.chat.at(-1)).toMatchObject({ role: "student" });
  });

  it("returns to teaching when an answer request fails", () => {
    let state = classroomReducer(teaching(), actions.studentAsked("Why?"));
    state = classroomReducer(
      state,
      actions.requestFailed(new Error("x"), "Try again.", "upstream_error", "answer"),
    );
    expect(state.phase).toBe("teaching");
    expect(state.answer).toBeNull();
    expect(state.chat.at(-1)).toMatchObject({ role: "teacher", text: "Try again." });
  });

  it("keeps a paused lesson paused when a stream error arrives", () => {
    const paused = classroomReducer(teaching(), actions.pause());
    const state = classroomReducer(paused, actions.error("upstream_error", "Oops", "lesson"));
    expect(state.phase).toBe("paused");
  });
});

describe("classroomReducer - answering after the lesson ended", () => {
  const finished = () => classroomReducer(teaching(), actions.next());

  it("returns to finished once the answer is done", () => {
    let state = classroomReducer(finished(), actions.studentAsked("Why?"));
    expect(state.phase).toBe("answering");
    state = classroomReducer(state, actions.answer("Because.", "Why", null, false));
    state = classroomReducer(state, actions.answerFinished());
    expect(state.phase).toBe("finished");
  });

  it("returns to finished when the answer request fails", () => {
    let state = classroomReducer(finished(), actions.studentAsked("Why?"));
    state = classroomReducer(state, actions.error("upstream_error", "Oops", "answer"));
    expect(state.phase).toBe("finished");
  });

  it("keeps the finished return point across a second question", () => {
    let state = classroomReducer(finished(), actions.studentAsked("One?"));
    state = classroomReducer(state, actions.studentAsked("Two?"));
    state = classroomReducer(state, actions.answerFinished());
    expect(state.phase).toBe("finished");
  });

  it("goto from finished resumes teaching at that step", () => {
    const state = classroomReducer(finished(), actions.goto(0));
    expect(state.phase).toBe("teaching");
    expect(state.currentStep).toBe(0);
  });
});
