import { strings } from "@aipilot/protocol";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boardItem } from "@/test/board.testkit";
import { useSetLang } from "../i18n";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { createTwoStepPlan, langWrapper } from "./useClassroom.testkit";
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

/** The hook inside a real `LangProvider`, so the interface language can actually be changed. */
const langHarness = () =>
  renderHook(() => ({ classroom: useClassroom(), setLang: useSetLang() }), langWrapper);

/**
 * What the interface language is allowed to change, and what it must not (C4).
 *
 * `useClassStart`'s effect lists these callbacks, and that effect is the one that buys lessons.
 * While they were rebuilt per language, every press re-ran it — aborting the switch it had just
 * sent. The identity assertion is the cheap, fast-failing guard on that; the behavioural proof
 * lives in `useClassStart.language.test.ts`.
 */
describe("the callbacks a language change must not rebuild", () => {
  const STABLE = ["startLesson", "resumeLesson", "reset", "askQuestion", "changeLanguage"] as const;

  it.each(STABLE)("leaves %s identical", async (name) => {
    mockApi();
    const { result } = langHarness();
    await act(async () => {
      await result.current.classroom.startLesson({ topic: "Photosynthesis" });
    });
    const before = result.current.classroom;

    act(() => result.current.setLang("hi"));

    expect(Object.is(before[name], result.current.classroom[name])).toBe(true);
  });

  /**
   * And the thing the ref buys back: the catalog is read when the failure happens, not when the
   * callback was built, so a switch that fails after the press explains itself in the language the
   * student just chose. The rejection is DEFERRED on purpose — a synchronous one would land before
   * the re-render that updates the ref and would pass for the wrong reason.
   */
  it("reports a failure after the press in the language just chosen", async () => {
    let fail!: () => void;
    const failing = new Promise<never>((_resolve, reject) => {
      fail = () => reject(new Error("upstream went away"));
    });
    vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(((options) =>
      options.path.endsWith("/language")
        ? (async function* (): AsyncGenerator<LessonEvent> {
            await failing;
            // Never reached — `failing` rejects. A stream that dies before its first event.
            yield { type: "done" };
          })()
        : events(LESSON_EVENTS)) as typeof streamModule.streamLessonEvents);

    const { result } = langHarness();
    await act(async () => {
      await result.current.classroom.startLesson({ topic: "Photosynthesis" });
    });

    let switching!: Promise<void>;
    act(() => {
      switching = result.current.classroom.changeLanguage("hi");
      result.current.setLang("hi");
    });
    await act(async () => {
      fail();
      await switching;
    });

    const said = result.current.classroom.state.chat.at(-1)?.text;
    expect(said).toBe(strings("hi").classroom.apiGeneric);
    expect(said).not.toBe(strings("en").classroom.apiGeneric);
  });
});
