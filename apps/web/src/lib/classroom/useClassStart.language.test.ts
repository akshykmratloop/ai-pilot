import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as lessonsApi from "../api/lessons";
import { useSetLang } from "../i18n";
import * as streamModule from "../sse/stream";
import type { LessonEvent } from "../sse/stream";
import { useClassStart, type ClassStartOptions } from "./useClassStart";
import { useClassroom } from "./useClassroom";
import { langWrapper, mockPlan } from "./useClassroom.testkit";

/**
 * A file of its own for one invariant: **pressing the language button must not destroy the
 * request that press just sent.** (C4, found by V13's first browser run.)
 *
 * Separate from `useClassStart.test.ts` because that file is at 178 of its 200 permitted code
 * lines, and because this invariant is worth finding by name.
 *
 * What made the defect survive: `setUiLang` gives `useStrings()` a new object, which rebuilds
 * `run`/`startLesson`/`askQuestion`/`resumeLesson`, which are listed in the class-start effect's
 * dependency array — so the effect re-ran on every press and its cleanup called `reset()`, which
 * aborted the in-flight `/language` stream and cleared `langChip`. `reducer.language.test.ts`
 * never saw it because it dispatches the replacement plan onto a state nothing had reset.
 *
 * **`langWrapper` is load-bearing here.** Outside a real provider `setLang` is a no-op, so `copy`
 * would never change and this test could not fail even with the defect present.
 */

const OPTIONS: ClassStartOptions = {
  topic: mockPlan.topic,
  level: "primary",
  lang: "en",
  awaitingStart: false,
};

const LESSON_EVENTS: LessonEvent[] = [
  {
    type: "plan_started",
    lessonId: mockPlan.lessonId,
    topic: mockPlan.topic,
    level: "primary",
    lang: "en",
    style: "auto",
  },
  { type: "plan", plan: mockPlan },
  { type: "done" },
];

/** The replacement class: Hindi from step 1, so the chip is `{ 1, "en" }`. */
const REPLACEMENT: LessonEvent[] = [
  { type: "plan", plan: { ...mockPlan, lang: "hi" as const, replacedFrom: 1 } },
  { type: "done" },
];

interface Call {
  path: string;
  signal?: AbortSignal;
}

/**
 * The `/language` stream is HELD until the test releases it.
 *
 * Not a convenience: once `run` reaches its `finally` it drops the controller, so a later
 * `reset()` aborts nothing and `signal.aborted` would read `false` **even with the defect
 * present**. Holding the stream is what makes that assertion mean something.
 */
function mockApi(): { calls: Call[]; release: () => void } {
  const calls: Call[] = [];
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(((options) => {
    calls.push({ path: options.path, signal: options.signal });
    if (!options.path.endsWith("/language")) {
      return (async function* () {
        await Promise.resolve();
        for (const event of LESSON_EVENTS) yield event;
      })();
    }
    return (async function* () {
      await held;
      for (const event of REPLACEMENT) yield event;
    })();
  }) as typeof streamModule.streamLessonEvents);
  return { calls, release };
}

const bought = (calls: Call[]) => calls.filter((call) => call.path === "/v1/lessons").length;

function harness() {
  return renderHook(() => {
    const classroom = useClassroom();
    useClassStart(classroom, OPTIONS);
    return { classroom, setLang: useSetLang() };
  }, langWrapper);
}

let snapshot: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.sessionStorage.clear();
  snapshot = vi.spyOn(lessonsApi, "fetchLessonSnapshot");
  /* `null` on purpose: a resume that answers "gone" is what makes the paid path observable, so
     "a language press buys a second class" is a RED here and not merely a guard. */
  snapshot.mockResolvedValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("a language press during a running class", () => {
  it("leaves its own switch in flight, resumes nothing and buys nothing", async () => {
    const api = mockApi();
    const { result } = harness();
    await waitFor(() => expect(result.current.classroom.state.lessonId).toBe(mockPlan.lessonId));
    const boughtBefore = bought(api.calls);
    const snapshotsBefore = snapshot.mock.calls.length;

    /*
     * The press, in the order `ClassroomScreen.onLanguageChange` presses it: the request goes out
     * and THEN the chrome flips. Deliberately not awaited — the switch has to still be in flight
     * when the flip lands, which is the whole situation under test. A synchronous `act` is what
     * flushes the re-render, the effect cleanup and (on a broken build) the abort.
     */
    let switching!: Promise<void>;
    act(() => {
      switching = result.current.classroom.changeLanguage("hi");
      result.current.setLang("hi");
    });

    /* Soft, all four: these are four different consequences of one fault, and a run that stops at
       the first says "the switch is aborted" while hiding that it also resumed, paid and lost the
       chip. A soft assertion still fails the test. */
    const languageCall = api.calls.find((call) => call.path.endsWith("/language"));
    expect(languageCall).toBeDefined();
    expect.soft(languageCall?.signal?.aborted).toBe(false);

    // The start effect defers its work a tick, so give a re-run the turn it would have taken.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect.soft(snapshot.mock.calls).toHaveLength(snapshotsBefore);
    expect.soft(bought(api.calls)).toBe(boughtBefore);

    await act(async () => {
      api.release();
      await switching;
    });
    expect.soft(result.current.classroom.state.langChip).toEqual({
      fromStepIndex: 1,
      previousLang: "en",
    });
  });
});
