import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useClassroom } from "./useClassroom";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { mockPlan, createTwoStepPlan, mockStreamLessonEvents } from "./useClassroom.testkit";

describe("useClassroom - step navigation", () => {
  beforeEach(() => {
    vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(() => {
      return (async function* () {})();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("navigates to a step", async () => {
    const { result } = renderHook(() => useClassroom());
    const twoStepPlan = createTwoStepPlan();

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(twoStepPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    act(() => {
      result.current.goToStep(1);
    });

    expect(result.current.state.currentStep).toBe(1);
  });

  it("clampsgoToStep to valid range", async () => {
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield { type: "plan", plan: mockPlan };
          yield { type: "done" };
        },
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    act(() => {
      result.current.goToStep(-5);
    });
    expect(result.current.state.currentStep).toBe(0);

    act(() => {
      result.current.goToStep(100);
    });
    expect(result.current.state.currentStep).toBe(1); // 2 steps, so max is 1
  });

  it("moves to next step", async () => {
    const { result } = renderHook(() => useClassroom());
    const twoStepPlan = createTwoStepPlan();

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(twoStepPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    act(() => {
      result.current.next();
    });

    expect(result.current.state.currentStep).toBe(1);
  });

  it("transitions to finished at last step", async () => {
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(
        async function* (): AsyncGenerator<LessonEvent> {
          yield { type: "plan", plan: mockPlan };
          yield { type: "done" };
        },
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    // Move to last step first
    act(() => {
      result.current.goToStep(1);
    });

    act(() => {
      result.current.next(); // Move beyond last step
    });

    expect(result.current.state.phase).toBe("finished");
  });

  it("moves to previous step", async () => {
    const { result } = renderHook(() => useClassroom());
    const twoStepPlan = createTwoStepPlan();

    await act(async () => {
      vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
        mockStreamLessonEvents(twoStepPlan),
      );
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
      result.current.next();
    });

    act(() => {
      result.current.previous();
    });

    expect(result.current.state.currentStep).toBe(0);
  });
});
