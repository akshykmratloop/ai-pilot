// @vitest-environment node
import { describe, it, expect } from "vitest";
import { boardItem } from "@/test/board.testkit";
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
      style: "flat_vector" as const,
      labels: [],
    },
    {
      index: 1,
      title: "Water",
      narration: "Plants need water",
      caption: "Water is important",
      visualBrief: "Show water",
      visualKind: "canvas" as const,
      style: "flat_vector" as const,
      labels: [],
    },
  ],
};

describe("classroomReducer - navigation and chat", () => {
  it("handles error after lesson (appends chat message, clears answer)", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.answer("Previous answer", "Title", null, false));
    expect(state.answer).not.toBeNull();

    state = classroomReducer(
      state,
      actions.error("internal_error", "Something went wrong", "answer"),
    );
    expect(state.phase).toBe("teaching");
    expect(state.answer).toBeNull();
    expect(state.chat).toContainEqual(
      expect.objectContaining({
        role: "teacher",
        text: expect.stringContaining("Something went wrong"),
      }),
    );
  });

  it("appends student chat message", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.studentAsked("What is photosynthesis?"));
    expect(state.chat).toContainEqual(
      expect.objectContaining({
        role: "student",
        text: "What is photosynthesis?",
      }),
    );
  });

  it("clamps goto to valid step range", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));

    state = classroomReducer(state, actions.goto(-1));
    expect(state.currentStep).toBe(0);

    state = classroomReducer(state, actions.goto(100));
    expect(state.currentStep).toBe(1); // Last step index

    state = classroomReducer(state, actions.goto(1));
    expect(state.currentStep).toBe(1);
  });

  it("next at last step transitions to finished", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.goto(1)); // Last step

    state = classroomReducer(state, actions.next());
    expect(state.phase).toBe("finished");
  });

  it("next before last step increments currentStep", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.next());
    expect(state.currentStep).toBe(1);
    expect(state.phase).toBe("teaching");
  });

  it("previous decrements currentStep and returns to teaching from finished", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.goto(1));
    state = classroomReducer(state, actions.next()); // Now finished
    expect(state.phase).toBe("finished");

    state = classroomReducer(state, actions.previous());
    expect(state.currentStep).toBe(0);
    expect(state.phase).toBe("teaching");
  });

  it("previous clamps at 0", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.previous());
    expect(state.currentStep).toBe(0);
  });

  it("pause only works from teaching", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.pause());
    expect(state.phase).toBe("paused");

    // Can't pause again
    state = classroomReducer(state, actions.pause());
    expect(state.phase).toBe("paused");
  });

  it("resume only works from paused", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.pause());
    state = classroomReducer(state, actions.resume());
    expect(state.phase).toBe("teaching");
  });

  it("answer_finished clears answer and returns to teaching", () => {
    let state = classroomReducer(
      initialClassroomState(),
      actions.answer("Answer", "Title", null, false),
    );
    expect(state.phase).toBe("answering");

    state = classroomReducer(state, actions.answerFinished());
    expect(state.answer).toBeNull();
    expect(state.phase).toBe("teaching");
  });

  it("request_failed appends error message and clears answer", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.answer("Previous", "Title", null, false));

    state = classroomReducer(
      state,
      actions.requestFailed(
        new Error("Network error"),
        "Check your connection",
        "internal_error",
        "answer",
      ),
    );
    expect(state.answer).toBeNull();
    expect(state.chat).toContainEqual(
      expect.objectContaining({
        role: "teacher",
        text: "Check your connection",
      }),
    );
  });

  it("reset returns to initial state", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.reset());
    expect(state).toEqual(initialClassroomState());
  });

  it("handles out-of-order board_item events", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    // Receive visual for step 1 first
    state = classroomReducer(state, actions.boardItem(boardItem({ stepIndex: 1 })));
    expect(state.visuals[1]?.state).toBe("ready");
    expect(state.visuals[0]?.state).toBe("pending");
  });
});
