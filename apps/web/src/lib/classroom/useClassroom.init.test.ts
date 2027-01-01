import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useClassroom } from "./useClassroom";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";

const mockPlan = {
  lessonId: "550e8400-e29b-41d4-a716-446655440000",
  topic: "Photosynthesis",
  title: "How Plants Make Food",
  summary: "Learn how plants convert sunlight into energy",
  steps: [
    {
      index: 0,
      title: "Step 1",
      narration: "First step",
      caption: "Step 1 caption",
      visualBrief: "Step 1 visual",
      visualKind: "svg" as const,
      style: "flat_vector" as const,
      labels: [],
    },
    {
      index: 1,
      title: "Step 2",
      narration: "Second step",
      caption: "Step 2 caption",
      visualBrief: "Step 2 visual",
      visualKind: "canvas" as const,
      style: "flat_vector" as const,
      labels: [],
    },
  ],
};

describe("useClassroom - initialization", () => {
  beforeEach(() => {
    vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(() => {
      return (async function* () {})();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes with idle state", () => {
    const { result } = renderHook(() => useClassroom());
    expect(result.current.state.phase).toBe("idle");
    expect(result.current.state.lesson).toBeNull();
  });

  it("starts a lesson", async () => {
    const mockStream = vi.fn(async function* (): AsyncGenerator<LessonEvent> {
      yield { type: "plan", plan: mockPlan };
      yield { type: "done" };
    });

    vi.mocked(streamModule.streamLessonEvents).mockImplementation(
      mockStream as unknown as typeof streamModule.streamLessonEvents,
    );

    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("teaching");
      expect(result.current.state.lesson).toEqual({
        title: mockPlan.title,
        steps: mockPlan.steps,
      });
    });
  });

  // The opener's step arrives first so the class can start; the plan follows.
  it("teaches the first step before the plan arrives", async () => {
    vi.mocked(streamModule.streamLessonEvents).mockImplementation(
      async function* (): AsyncGenerator<LessonEvent> {
        yield { type: "plan_step", step: mockPlan.steps[0]! };
      },
    );

    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("teaching");
      expect(result.current.state.lesson).toEqual({ title: null, steps: [mockPlan.steps[0]] });
      expect(result.current.state.planComplete).toBe(false);
    });
  });

  it("validates lesson request", async () => {
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      await result.current.startLesson({ topic: "", level: "primary" }); // Invalid empty topic
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("error");
      expect(result.current.state.error).toMatchObject({ code: "invalid_request" });
    });
  });
});
