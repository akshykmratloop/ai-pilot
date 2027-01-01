import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boardItem } from "@/test/board.testkit";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { createTwoStepPlan } from "./useClassroom.testkit";
import { useClassroom } from "./useClassroom";

/**
 * `changeLanguage` over the real hook (C4, client half).
 *
 * The request shape matters as much as the result: the server re-plans from `fromStepIndex`, so
 * sending the wrong step silently rewrites part of the class the student has already heard.
 */

const plan = createTwoStepPlan();

function events(list: LessonEvent[]): AsyncGenerator<LessonEvent> {
  return (async function* () {
    await Promise.resolve();
    for (const event of list) yield event;
  })();
}

const LESSON_EVENTS: LessonEvent[] = [
  {
    type: "plan_started",
    lessonId: plan.lessonId,
    topic: plan.topic,
    level: "primary",
    lang: "en",
    style: "auto",
  },
  { type: "plan", plan },
  { type: "board_item", item: boardItem({ stepIndex: 0 }) },
  { type: "done" },
];

const REPLACEMENT: LessonEvent[] = [
  {
    type: "plan",
    plan: {
      ...plan,
      lang: "hi",
      replacedFrom: 1,
      steps: [plan.steps[0]!, { ...plan.steps[1]!, title: "दूसरा चरण" }],
    },
  },
  { type: "done" },
];

interface Call {
  path: string;
  body: Record<string, unknown>;
}

function mockApi(replacement: LessonEvent[] = REPLACEMENT): Call[] {
  const calls: Call[] = [];
  vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(((opts) => {
    calls.push({ path: opts.path, body: opts.body });
    return opts.path.endsWith("/language") ? events(replacement) : events(LESSON_EVENTS);
  }) as typeof streamModule.streamLessonEvents);
  return calls;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("changeLanguage", () => {
  it("asks the server to continue from the step the student is on", async () => {
    const calls = mockApi();
    const { result } = renderHook(() => useClassroom());

    await act(async () => {
      await result.current.startLesson({ topic: "Photosynthesis" });
    });
    act(() => result.current.goToStep(1));
    await act(async () => {
      await result.current.changeLanguage("hi");
    });

    const request = calls.find((call) => call.path.endsWith("/language"));
    expect(request?.path).toBe(`/v1/lessons/${plan.lessonId}/language`);
    expect(request?.body).toEqual({ lang: "hi", fromStepIndex: 1 });
  });

  it("applies the replacement to the class", async () => {
    mockApi();
    const { result } = renderHook(() => useClassroom());
    await act(async () => {
      await result.current.startLesson({ topic: "Photosynthesis" });
    });
    await act(async () => {
      await result.current.changeLanguage("hi");
    });

    await waitFor(() => expect(result.current.state.lang).toBe("hi"));
    expect(result.current.state.langChip).toEqual({ fromStepIndex: 1, previousLang: "en" });
    expect(result.current.state.lesson?.steps[1]?.title).toBe("दूसरा चरण");
  });

  /** A class already in that language costs nothing: no request at all, not an empty one. */
  it("does not call the server when the class is already in that language", async () => {
    const calls = mockApi();
    const { result } = renderHook(() => useClassroom());
    await act(async () => {
      await result.current.startLesson({ topic: "Photosynthesis" });
    });
    const before = calls.length;

    await act(async () => {
      await result.current.changeLanguage("en");
    });
    expect(calls.length).toBe(before);
  });

  it("does nothing before a lesson exists", async () => {
    const calls = mockApi();
    const { result } = renderHook(() => useClassroom());
    await act(async () => {
      await result.current.changeLanguage("hi");
    });
    expect(calls).toHaveLength(0);
  });
});
