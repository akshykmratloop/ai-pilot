import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useClassroom } from "./useClassroom";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { mockPlan, mockStreamLessonEvents } from "./useClassroom.testkit";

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
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(mockPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield {
            type: "answer",
            narration: "Great question!",
            caption: "Answer",
            insertAfterStep: null,
            hasVisual: false,
          };
          yield { type: "done" };
        },
      );
      await result.current.askQuestion("What is photosynthesis?");
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("answering");
      expect(result.current.state.answer).not.toBeNull();
      expect(result.current.state.answer?.narration).toBe("Great question!");
    });
  });

  it("validates question request", async () => {
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(mockPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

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
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(mockPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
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

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(mockPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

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
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(mockPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    expect(result.current.state.phase).toBe("teaching");

    act(() => {
      result.current.reset();
    });

    expect(result.current.state.phase).toBe("idle");
    expect(result.current.state.lesson).toBeNull();
  });
});
