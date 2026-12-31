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
    },
    {
      index: 1,
      title: "Step 2",
      narration: "Second step",
      caption: "Step 2 caption",
      visualBrief: "Step 2 visual",
      visualKind: "canvas" as const,
    },
  ],
};

describe("useClassroom - questions and interactions", () => {
  beforeEach(() => {
    vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(() => {
      return (async function* () {})();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks a question", async () => {
    const mockStream = vi.fn(async function* (): AsyncGenerator<LessonEvent> {
      yield { type: "plan", plan: mockPlan };
      yield { type: "done" };
    });

    vi.mocked(streamModule.streamLessonEvents).mockImplementation(
      mockStream as unknown as typeof streamModule.streamLessonEvents,
    );

    const { result } = renderHook(() => useClassroom());

    // Start a lesson first
    await act(async () => {
      await result.current.startLesson("Photosynthesis", "primary");
    });

    // Reset mock for the question stream
    mockStream.mockImplementation(async function* (): AsyncGenerator<LessonEvent> {
      yield {
        type: "answer",
        narration: "Great question!",
        caption: "Answer",
        insertAfterStep: null,
        hasVisual: false,
      };
      yield { type: "done" };
    });

    await act(async () => {
      await result.current.askQuestion("What is photosynthesis?");
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("answering");
      expect(result.current.state.answer).not.toBeNull();
      expect(result.current.state.answer?.narration).toBe("Great question!");
    });
  });

  it("validates question request", async () => {
    const mockStream = vi.fn(async function* (): AsyncGenerator<LessonEvent> {
      yield { type: "plan", plan: mockPlan };
      yield { type: "done" };
    });

    vi.mocked(streamModule.streamLessonEvents).mockImplementation(
      mockStream as unknown as typeof streamModule.streamLessonEvents,
    );

    const { result } = renderHook(() => useClassroom());

    // Start a lesson
    await act(async () => {
      await result.current.startLesson("Photosynthesis", "primary");
    });

    // Ask invalid question (empty)
    await act(async () => {
      await result.current.askQuestion("");
    });

    await waitFor(() => {
      expect(result.current.state.chat).toContainEqual(
        expect.objectContaining({
          role: "teacher",
        }),
      );
    });
  });

  it("pauses and resumes", async () => {
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield { type: "plan", plan: mockPlan };
          yield { type: "done" };
        },
      );
      await result.current.startLesson("Photosynthesis", "primary");
    });

    act(() => {
      result.current.pause();
    });
    expect(result.current.state.phase).toBe("paused");

    act(() => {
      result.current.resume();
    });
    expect(result.current.state.phase).toBe("teaching");
  });

  it("finishes answer", async () => {
    const { result } = renderHook(() => useClassroom());

    // Start lesson
    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield { type: "plan", plan: mockPlan };
          yield { type: "done" };
        },
      );
      await result.current.startLesson("Photosynthesis", "primary");
    });

    // Ask question
    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield {
            type: "answer",
            narration: "Answer",
            caption: "Title",
            insertAfterStep: null,
            hasVisual: false,
          };
          yield { type: "done" };
        },
      );
      await result.current.askQuestion("Question?");
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("answering");
    });

    act(() => {
      result.current.finishAnswer();
    });

    expect(result.current.state.phase).toBe("teaching");
    expect(result.current.state.answer).toBeNull();
  });

  it("resets to initial state", async () => {
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield { type: "plan", plan: mockPlan };
          yield { type: "done" };
        },
      );
      await result.current.startLesson("Photosynthesis", "primary");
    });

    expect(result.current.state.phase).toBe("teaching");

    act(() => {
      result.current.reset();
    });

    expect(result.current.state.phase).toBe("idle");
    expect(result.current.state.lesson).toBeNull();
  });
});
