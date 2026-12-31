import { ANSWER_VISUAL_INDEX, type StepVisual } from "@aipilot/protocol";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { createTwoStepPlan } from "./useClassroom.testkit";
import { useClassroom } from "./useClassroom";

const plan = createTwoStepPlan();

function visual(stepIndex: number, html = "<svg></svg>"): StepVisual {
  return { stepIndex, kind: "svg", html };
}

type StreamFn = typeof streamModule.streamLessonEvents;

function events(list: LessonEvent[]): AsyncGenerator<LessonEvent> {
  return (async function* () {
    await Promise.resolve();
    for (const event of list) yield event;
  })();
}

function rejectingStream(error: Error): AsyncGenerator<LessonEvent> {
  const stream: AsyncGenerator<LessonEvent> = {
    next: () => Promise.reject(error),
    return: () => Promise.resolve({ done: true, value: undefined }),
    throw: (reason: unknown) => Promise.reject(reason),
    [Symbol.asyncIterator]: () => stream,
    [Symbol.asyncDispose]: () => Promise.resolve(),
  };
  return stream;
}

/** First call serves the lesson; later calls are repair requests answered by `repair`. */
function mockApi(
  lessonEvents: LessonEvent[],
  repair: (path: string, body: Record<string, unknown>) => AsyncGenerator<LessonEvent>,
) {
  const spy = vi
    .spyOn(streamModule, "streamLessonEvents")
    .mockImplementation(((opts) =>
      opts.path === "/v1/lessons"
        ? events(lessonEvents)
        : repair(opts.path, opts.body)) as StreamFn);
  return spy;
}

function lessonWith(withVisual: boolean): LessonEvent[] {
  return [
    { type: "plan", plan },
    ...(withVisual ? [{ type: "step_visual", visual: visual(0) } as const] : []),
    { type: "done" },
  ];
}

describe("useClassroom - visual repair", () => {
  afterEach(() => vi.restoreAllMocks());

  it("replaces a crashed picture with the redrawn one and marks it repaired", async () => {
    const spy = mockApi(lessonWith(true), () =>
      events([
        { type: "step_visual", visual: visual(0, "<svg id='fixed'></svg>") },
        { type: "done" },
      ]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson("Photosynthesis", "primary"));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(0, "ReferenceError: x is not defined"));

    const slot = result.current.state.visuals[0];
    expect(slot).toMatchObject({ state: "ready", repaired: true });
    expect(spy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: `/v1/lessons/${plan.lessonId}/steps/0/repair`,
        body: { errorMessage: "ReferenceError: x is not defined" },
      }),
    );
  });

  it("falls back to narration only when a repaired picture crashes again", async () => {
    const spy = mockApi(lessonWith(true), () =>
      events([{ type: "step_visual", visual: visual(0, "<svg id='v2'></svg>") }, { type: "done" }]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson("Photosynthesis", "primary"));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(0, "boom"));
    const callsAfterFirst = spy.mock.calls.length;
    await act(() => result.current.repairVisual(0, "boom again"));

    expect(result.current.state.visuals[0]).toEqual({ state: "failed" });
    expect(spy.mock.calls.length).toBe(callsAfterFirst);
  });

  it("marks the picture failed when the redraw fails", async () => {
    mockApi(lessonWith(true), () =>
      events([{ type: "step_visual_failed", stepIndex: 0, reason: "nope" }, { type: "done" }]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson("Photosynthesis", "primary"));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(0, "boom"));

    expect(result.current.state.visuals[0]).toEqual({ state: "failed" });
  });

  it("marks the picture failed when the repair request errors out", async () => {
    mockApi(lessonWith(true), () => rejectingStream(new Error("offline")));
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson("Photosynthesis", "primary"));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(0, "boom"));

    expect(result.current.state.visuals[0]).toEqual({ state: "failed" });
  });

  it("sends one request when the same picture reports several errors at once", async () => {
    const spy = mockApi(lessonWith(true), () => events([{ type: "done" }]));
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson("Photosynthesis", "primary"));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));
    const before = spy.mock.calls.length;

    await act(async () => {
      await Promise.all([
        result.current.repairVisual(0, "first"),
        result.current.repairVisual(0, "second"),
      ]);
    });

    expect(spy.mock.calls.length - before).toBe(1);
  });

  it("ignores a repair for a picture that is not ready", async () => {
    const spy = mockApi(lessonWith(false), () => events([{ type: "done" }]));
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson("Photosynthesis", "primary"));
    const before = spy.mock.calls.length;

    await act(() => result.current.repairVisual(0, "boom"));
    await act(() => result.current.repairVisual(ANSWER_VISUAL_INDEX, "boom"));

    expect(spy.mock.calls.length).toBe(before);
  });
});
