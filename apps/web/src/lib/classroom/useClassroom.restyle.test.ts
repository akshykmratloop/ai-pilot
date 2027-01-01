import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { createTwoStepPlan } from "./useClassroom.testkit";
import { useClassroom } from "./useClassroom";

const plan = createTwoStepPlan();
const STEP_ITEM = boardItem({ stepIndex: 0, style: "flat_vector" });
/** What the server sends back: a NEW id, the source origin, the chosen style. */
const RESTYLED = boardItem({ visualId: VISUAL_IDS[1], stepIndex: 0, style: "doodle" });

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

function mockApi(
  lessonEvents: LessonEvent[],
  restyle: (path: string, body: Record<string, unknown>) => AsyncGenerator<LessonEvent>,
) {
  return vi
    .spyOn(streamModule, "streamLessonEvents")
    .mockImplementation(((opts) =>
      opts.path === "/v1/lessons"
        ? events(lessonEvents)
        : restyle(opts.path, opts.body)) as StreamFn);
}

const LESSON: LessonEvent[] = [
  { type: "plan", plan },
  { type: "board_item", item: STEP_ITEM },
  { type: "done" },
];

async function startedLesson(
  restyle: (path: string, body: Record<string, unknown>) => AsyncGenerator<LessonEvent>,
) {
  const spy = mockApi(LESSON, restyle);
  const { result } = renderHook(() => useClassroom());
  await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
  await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));
  return { result, spy };
}

describe("useClassroom - restyle", () => {
  afterEach(() => vi.restoreAllMocks());

  it("asks the API to draw the picture on screen in the chosen style", async () => {
    const { result, spy } = await startedLesson(() =>
      events([{ type: "board_item", item: RESTYLED }, { type: "done" }]),
    );

    await act(() => result.current.restyleVisual(STEP_ITEM, "doodle"));

    expect(spy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: `/v1/lessons/${plan.lessonId}/steps/0/restyle`,
        body: {
          visualId: STEP_ITEM.visualId,
          style: "doodle",
          // The SOURCE origin, which is what routes the new picture back into the slot the old
          // one occupies.
          origin: "plan",
        },
      }),
    );
    expect(result.current.state.visuals[0]).toEqual({ state: "ready", item: RESTYLED });
  });

  /**
   * The reason a restyle mints a fresh id server-side: `repaired` is the flag that spends a
   * picture's one automatic redraw. If a restyle set it, a student who changed the look would
   * silently lose the crash protection for that picture.
   */
  it("does not mark the picture repaired, so a later crash still gets its one repair", async () => {
    const { result } = await startedLesson(() =>
      events([{ type: "board_item", item: RESTYLED }, { type: "done" }]),
    );

    await act(() => result.current.restyleVisual(STEP_ITEM, "doodle"));

    expect(result.current.state.visuals[0]).not.toMatchObject({ repaired: true });
  });

  /** The whole point of the hook: a restyle never costs the student a working picture. */
  it("keeps the old picture on screen while the new one is being drawn", async () => {
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { result } = await startedLesson(() =>
      (async function* () {
        await held;
        yield { type: "board_item", item: RESTYLED } as LessonEvent;
        yield { type: "done" } as LessonEvent;
      })(),
    );

    let pending: Promise<void> | undefined;
    await act(() => {
      pending = result.current.restyleVisual(STEP_ITEM, "doodle");
      return Promise.resolve();
    });

    // Mid-flight: the control says busy and the board has not moved.
    await waitFor(() => expect(result.current.restyling).toBe(STEP_ITEM.visualId));
    expect(result.current.state.visuals[0]).toEqual({ state: "ready", item: STEP_ITEM });

    release?.();
    await act(async () => {
      await pending;
    });
    expect(result.current.state.visuals[0]).toEqual({ state: "ready", item: RESTYLED });
    expect(result.current.restyling).toBeNull();
  });

  it.each([
    [
      "the server could not draw it",
      () =>
        events([
          {
            type: "board_item_failed",
            visualId: VISUAL_IDS[1],
            stepIndex: 0,
            origin: "plan",
            reason: "Could not redraw this picture",
          },
          { type: "done" },
        ]),
    ],
    ["the stream broke", () => rejectingStream(new Error("network"))],
  ])("leaves the working picture in place when %s", async (_name, restyle) => {
    const { result } = await startedLesson(restyle);

    await act(() => result.current.restyleVisual(STEP_ITEM, "doodle"));

    // The picture the student was looking at, untouched — not a failed slot and not a blank.
    expect(result.current.state.visuals[0]).toEqual({ state: "ready", item: STEP_ITEM });
    expect(result.current.restyleFailed).toBe(true);
    expect(result.current.restyling).toBeNull();
  });

  /**
   * §2.2b's regression. A restyled ANSWER picture has to land on `answer.visual`; the step index
   * it carries belongs to the step it sits after, and a picture dropped there would replace a
   * different, hidden picture while the visible board sat still.
   */
  it("routes a restyled answer picture to the answer slot, not the step's", async () => {
    const answerItem = boardItem({ stepIndex: 0, origin: "talk", style: "flat_vector" });
    const restyledAnswer = boardItem({
      visualId: VISUAL_IDS[1],
      stepIndex: 0,
      origin: "talk",
      style: "doodle",
    });
    const spy = mockApi(LESSON, () =>
      events([{ type: "board_item", item: restyledAnswer }, { type: "done" }]),
    );
    const { result } = renderHook(() => useClassroom());
    await act(() => result.current.startLesson({ topic: "Photosynthesis", level: "primary" }));
    await waitFor(() => expect(result.current.state.visuals[0]?.state).toBe("ready"));

    // Put an answer on stage, the way a raised hand does.
    spy.mockImplementation(((opts) =>
      opts.path === "/v1/lessons"
        ? events(LESSON)
        : events([
            {
              type: "answer",
              narration: "Because of chlorophyll.",
              caption: "Green cells",
              insertAfterStep: 0,
              hasVisual: true,
            },
            { type: "board_item", item: answerItem },
            { type: "done" },
          ])) as StreamFn);
    await act(() => result.current.askQuestion("Why is it green?"));
    await waitFor(() => expect(result.current.state.answer?.visual?.state).toBe("ready"));

    spy.mockImplementation(((opts) =>
      opts.path === "/v1/lessons"
        ? events(LESSON)
        : events([{ type: "board_item", item: restyledAnswer }, { type: "done" }])) as StreamFn);
    await act(() => result.current.restyleVisual(answerItem, "doodle"));

    expect(result.current.state.answer?.visual).toEqual({ state: "ready", item: restyledAnswer });
    // The step's own picture is exactly as it was.
    expect(result.current.state.visuals[0]).toEqual({ state: "ready", item: STEP_ITEM });
  });

  it("ignores a restyle of a picture that is not on screen", async () => {
    const { result, spy } = await startedLesson(() =>
      events([{ type: "board_item", item: RESTYLED }, { type: "done" }]),
    );
    const callsBefore = spy.mock.calls.length;

    await act(() =>
      result.current.restyleVisual(boardItem({ visualId: VISUAL_IDS[2], stepIndex: 1 }), "doodle"),
    );

    expect(spy.mock.calls).toHaveLength(callsBefore);
  });

  it("ignores a restyle before anything has been drawn", async () => {
    const { result, spy } = await startedLesson(() =>
      events([{ type: "board_item", item: RESTYLED }, { type: "done" }]),
    );
    const callsBefore = spy.mock.calls.length;

    await act(() => result.current.restyleVisual(null, "doodle"));

    expect(spy.mock.calls).toHaveLength(callsBefore);
  });
});
