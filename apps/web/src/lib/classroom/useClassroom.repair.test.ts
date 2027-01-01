import type { BoardItem } from "@aipilot/protocol";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { createTwoStepPlan } from "./useClassroom.testkit";
import { useClassroom } from "./useClassroom";

const plan = createTwoStepPlan();
const STEP_ITEM = boardItem({ stepIndex: 0 });

/** A redraw of the same picture: the id is reused, which is what makes it a repair. */
function redraw(html: string): BoardItem {
  return { ...STEP_ITEM, body: { ...STEP_ITEM.body, html } };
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
    ...(withVisual ? [{ type: "board_item", item: STEP_ITEM } as const] : []),
    { type: "done" },
  ];
}

describe("useClassroom - visual repair", () => {
  afterEach(() => vi.restoreAllMocks());

  it("replaces a crashed picture with the redrawn one and marks it repaired", async () => {
    const fixed = redraw("<svg id='fixed'></svg>");
    const spy = mockApi(lessonWith(true), () =>
      events([{ type: "board_item", item: fixed }, { type: "done" }]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(STEP_ITEM.visualId, "ReferenceError: x"));

    expect(result.current.state.visuals[0]).toEqual({
      state: "ready",
      item: fixed,
      repaired: true,
    });
    expect(spy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: `/v1/lessons/${plan.lessonId}/steps/0/repair`,
        body: {
          errorMessage: "ReferenceError: x",
          visualId: STEP_ITEM.visualId,
          origin: "plan",
          // The look the picture is actually in. After a restyle this is NOT the planner's
          // pick, and the plan is the server's only other source of it.
          style: STEP_ITEM.style,
        },
      }),
    );
  });

  it("falls back to narration only when a repaired picture crashes again", async () => {
    const spy = mockApi(lessonWith(true), () =>
      events([{ type: "board_item", item: redraw("<svg id='v2'></svg>") }, { type: "done" }]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(STEP_ITEM.visualId, "boom"));
    const callsAfterFirst = spy.mock.calls.length;
    await act(() => result.current.repairVisual(STEP_ITEM.visualId, "boom again"));

    expect(result.current.state.visuals[0]).toEqual({
      state: "failed",
      visualId: STEP_ITEM.visualId,
    });
    expect(spy.mock.calls.length).toBe(callsAfterFirst);
  });

  it("marks the picture failed when the redraw fails", async () => {
    mockApi(lessonWith(true), () =>
      events([
        {
          type: "board_item_failed",
          visualId: STEP_ITEM.visualId,
          stepIndex: 0,
          origin: "plan",
          reason: "nope",
        },
        { type: "done" },
      ]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(STEP_ITEM.visualId, "boom"));

    expect(result.current.state.visuals[0]).toEqual({
      state: "failed",
      visualId: STEP_ITEM.visualId,
    });
  });

  it("marks the picture failed when the repair request errors out", async () => {
    mockApi(lessonWith(true), () => rejectingStream(new Error("offline")));
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    await act(() => result.current.repairVisual(STEP_ITEM.visualId, "boom"));

    expect(result.current.state.visuals[0]).toEqual({
      state: "failed",
      visualId: STEP_ITEM.visualId,
    });
  });

  it("sends one request when the same picture reports several errors at once", async () => {
    const spy = mockApi(lessonWith(true), () => events([{ type: "done" }]));
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));
    const before = spy.mock.calls.length;

    await act(async () => {
      await Promise.all([
        result.current.repairVisual(STEP_ITEM.visualId, "first"),
        result.current.repairVisual(STEP_ITEM.visualId, "second"),
      ]);
    });

    expect(spy.mock.calls.length - before).toBe(1);
  });

  /** A pending slot has no id, and an id nothing holds names no picture: neither is repairable. */
  it("ignores a repair for a picture that is not ready", async () => {
    const spy = mockApi(lessonWith(false), () => events([{ type: "done" }]));
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    const before = spy.mock.calls.length;

    await act(() => result.current.repairVisual(null, "boom"));
    await act(() => result.current.repairVisual(VISUAL_IDS[3], "boom"));

    expect(spy.mock.calls.length).toBe(before);
  });
});
