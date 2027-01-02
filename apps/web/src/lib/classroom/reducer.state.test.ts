// @vitest-environment node
import { describe, it, expect } from "vitest";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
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
    expect(state.visuals[0]).toEqual({ state: "pending", visualId: null });
    expect(state.visuals[1]).toEqual({ state: "pending", visualId: null });
  });

  it("files a board_item under the step its item names", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    const item = boardItem({ stepIndex: 0 });
    state = classroomReducer(state, actions.boardItem(item));
    expect(state.visuals[0]).toEqual({ state: "ready", item });
  });

  /**
   * A first draw must NOT be marked repaired: `useVisualRepair` refuses a repaired slot, so a
   * wrong mark here means the one automatic redraw is spent before the picture ever crashes.
   */
  it("marks a board_item repaired only when it redraws an id already on the board", () => {
    const first = boardItem({ stepIndex: 0, html: "<svg id='v1'></svg>" });
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.boardItem(first));
    expect(state.visuals[0]).toEqual({ state: "ready", item: first });

    const redraw = { ...first, body: { ...first.body, html: "<svg id='v2'></svg>" } };
    state = classroomReducer(state, actions.boardItem(redraw));
    expect(state.visuals[0]).toEqual({ state: "ready", item: redraw, repaired: true });
  });

  it("files a board_item_failed under the step it names, with the id that failed", () => {
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(
      state,
      actions.boardItemFailed(VISUAL_IDS[0], 0, "plan", "generation failed"),
    );
    expect(state.visuals[0]).toEqual({ state: "failed", visualId: VISUAL_IDS[0] });
  });

  it("routes a talk-origin board_item to the answer", () => {
    let state = classroomReducer(
      initialClassroomState(),
      actions.answer("That is good", "Answer", null, true),
    );

    const item = boardItem({ visualId: VISUAL_IDS[1], stepIndex: 1, origin: "talk" });
    state = classroomReducer(state, actions.boardItem(item));

    expect(state.answer?.visual).toEqual({ state: "ready", item });
    // Routed by origin alone: step 1 exists in other tests and must not be written here.
    expect(state.visuals[1]).toBeUndefined();
  });

  /**
   * The bug this whole change exists to prevent. An answer's picture carries the index of the
   * step it sits after, so a failure routed by index would land on that step and blank the
   * good picture already drawn there — while the answer sat on a spinner forever.
   */
  it("routes a talk-origin failure to the answer and leaves that step's picture alone", () => {
    const stepItem = boardItem({ stepIndex: 1, html: "<svg id='step-1'></svg>" });
    let state = classroomReducer(initialClassroomState(), actions.plan(mockPlan));
    state = classroomReducer(state, actions.boardItem(stepItem));
    state = classroomReducer(state, actions.answer("Because of light", "Answer", 1, true));

    state = classroomReducer(
      state,
      actions.boardItemFailed(VISUAL_IDS[1], 1, "talk", "generation failed"),
    );

    expect(state.answer?.visual).toEqual({ state: "failed", visualId: VISUAL_IDS[1] });
    expect(state.visuals[1]).toEqual({ state: "ready", item: stepItem });
  });

  /** No answer on the floor means nowhere to put it: dropped, never filed onto a step. */
  it("drops a talk-origin picture that arrives with no answer", () => {
    const state = classroomReducer(
      initialClassroomState(),
      actions.boardItem(boardItem({ stepIndex: 1, origin: "talk" })),
    );
    expect(state.answer).toBeNull();
    expect(state.visuals).toEqual({});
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
      actions.error("topic_not_allowed", "That topic is not allowed", "lesson"),
    );
    expect(state.phase).toBe("error");
    expect(state.error?.code).toBe("topic_not_allowed");
    expect(state.error?.message).toBe("That topic is not allowed");
  });
});
