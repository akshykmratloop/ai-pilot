import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useClassroom } from "./useClassroom";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { ApiError } from "../api/errors";

const plan = {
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
  ],
};

type StreamFn = typeof streamModule.streamLessonEvents;

function mockStream(impl: (signal: AbortSignal | undefined) => AsyncGenerator<LessonEvent>) {
  vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(((opts) =>
    impl(opts.signal)) as StreamFn);
}

/** Resolves only when aborted, like a real fetch that is cancelled. */
async function* hangUntilAborted(signal: AbortSignal | undefined): AsyncGenerator<LessonEvent> {
  await new Promise<void>((resolve) => signal?.addEventListener("abort", () => resolve()));
  yield { type: "done" };
}

async function* failingStream(error: Error): AsyncGenerator<LessonEvent> {
  await Promise.resolve();
  if (error) throw error;
  yield { type: "done" };
}

describe("useClassroom - lifecycle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("still processes events after an abort-and-restart (StrictMode)", async () => {
    let calls = 0;
    mockStream((signal) => {
      calls += 1;
      if (calls === 1) return hangUntilAborted(signal);
      return (async function* (): AsyncGenerator<LessonEvent> {
        yield { type: "plan", plan };
        yield { type: "done" };
      })();
    });

    const { result } = renderHook(() => useClassroom());

    act(() => {
      void result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });
    await act(async () => {
      result.current.reset();
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    await waitFor(() => {
      expect(result.current.state.phase).toBe("teaching");
      expect(result.current.state.streaming).toBe(false);
    });
  });

  it("does not let a cancelled stream clear the newer stream's flag", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    mockStream((signal) => {
      calls += 1;
      if (calls === 1) return hangUntilAborted(signal);
      return (async function* (): AsyncGenerator<LessonEvent> {
        await gate;
        yield { type: "plan", plan };
      })();
    });

    const { result } = renderHook(() => useClassroom());
    act(() => {
      void result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });
    act(() => {
      void result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.state.streaming).toBe(true);

    await act(async () => {
      release();
    });
    await waitFor(() => expect(result.current.state.streaming).toBe(false));
  });

  it("shows the error phase when the first request fails", async () => {
    mockStream(() => failingStream(new ApiError(503, { status: 503 })));

    const { result } = renderHook(() => useClassroom());
    await act(async () => {
      await result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    });

    expect(result.current.state.phase).toBe("error");
    expect(result.current.state.error?.code).toBe("provider_unavailable");
    expect(result.current.state.streaming).toBe(false);
  });
});
