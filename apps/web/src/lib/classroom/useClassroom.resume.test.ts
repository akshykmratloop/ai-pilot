import { strings } from "@aipilot/protocol";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as lessonsApi from "../api/lessons";
import { useSetLang } from "../i18n";
import * as streamModule from "../sse/stream";
import { useClassroom } from "./useClassroom";
import { createTwoStepPlan, langWrapper, mockPlan, mockSnapshot } from "./useClassroom.testkit";

/**
 * Resuming a class the student was already in (K8, task 1.12).
 *
 * The assertion that matters most is the first one: a replay drives the classroom to the SAME
 * state a live stream does. That is what the whole design rests on — the server replays stored
 * events rather than a shape of its own, precisely so there is no second rehydrate path that can
 * drift from the live one.
 */

const POINT = {
  lessonId: mockPlan.lessonId,
  step: 1,
  topic: "Photosynthesis",
  level: "primary" as const,
};

let snapshot: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  snapshot = vi.spyOn(lessonsApi, "fetchLessonSnapshot");
  vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(() => (async function* () {})());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a replayed class", () => {
  /**
   * The substitute for an end-to-end reload until 1.0b's Playwright case exists, and named as
   * such: the same events are pushed down both paths and the WHOLE state is compared, field for
   * field, with nothing excluded. If a later change makes a replayed class differ from a live one
   * anywhere at all, this fails — which is the only way that difference gets noticed before a
   * student is looking at it.
   */
  it("reaches the same state as the live stream that produced it", async () => {
    const plan = createTwoStepPlan();
    const stored = mockSnapshot(plan);
    snapshot.mockResolvedValue(stored);
    vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
      (async function* () {
        for (const event of stored.events) yield event;
        yield { type: "done" as const };
      })(),
    );

    const live = renderHook(() => useClassroom());
    await live.result.current.startLesson({ topic: "Photosynthesis", level: "primary" });
    const replayed = renderHook(() => useClassroom());
    await replayed.result.current.resumeLesson({ ...POINT, step: 0 });

    await waitFor(() => expect(replayed.result.current.state.lesson).not.toBeNull());
    expect(replayed.result.current.state).toEqual(live.result.current.state);
  });

  it("puts the student back at the step they had reached", async () => {
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));
    const { result } = renderHook(() => useClassroom());

    await result.current.resumeLesson(POINT);
    await waitFor(() => expect(result.current.state.currentStep).toBe(1));
  });

  /** The stored step can outrun a plan that came back shorter; the reducer clamps it. */
  it("clamps a step the class no longer has", async () => {
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));
    const { result } = renderHook(() => useClassroom());

    await result.current.resumeLesson({ ...POINT, step: 9 });
    await waitFor(() => expect(result.current.state.currentStep).toBe(1));
  });

  /**
   * §3.11's "the stored `lang` wins over the URL", which is the line of that section most easily
   * lost: a class switched to Hindi mid-way must come back Hindi even when the link says English.
   * It is satisfied by the replay itself — `plan_started` carries the stored language.
   */
  it("comes back in the language it was taught in", async () => {
    const plan = createTwoStepPlan();
    const hindi = mockSnapshot(plan);
    hindi.events[0] = { ...hindi.events[0], lang: "hi" } as (typeof hindi.events)[number];
    snapshot.mockResolvedValue(hindi);
    const { result } = renderHook(() => useClassroom());

    await result.current.resumeLesson(POINT);
    await waitFor(() => expect(result.current.state.lang).toBe("hi"));
  });

  it("seeds the notebook with the questions already asked", async () => {
    snapshot.mockResolvedValue(
      mockSnapshot(createTwoStepPlan(), {
        history: [
          {
            question: "Why are leaves green?",
            answer: "Chlorophyll reflects green light.",
            caption: "Chlorophyll reflects green",
            visualBrief: null,
          },
        ],
      }),
    );
    const { result } = renderHook(() => useClassroom());

    await result.current.resumeLesson(POINT);
    await waitFor(() => expect(result.current.state.chat).toHaveLength(2));
    expect(result.current.state.chat.map((message) => message.role)).toEqual([
      "student",
      "teacher",
    ]);
    expect(result.current.state.chat[1]?.text).toBe("Chlorophyll reflects green light.");
  });

  /**
   * A resumed class is not mid-answer. Replaying `answer` would put the classroom back into the
   * answering phase for a question that was answered an hour ago, with Aria speaking it again.
   */
  it("is not left answering a question from an hour ago", async () => {
    snapshot.mockResolvedValue(
      mockSnapshot(createTwoStepPlan(), {
        history: [
          {
            question: "Why are leaves green?",
            answer: "Chlorophyll reflects green light.",
            caption: "Chlorophyll reflects green",
            visualBrief: null,
          },
        ],
      }),
    );
    const { result } = renderHook(() => useClassroom());

    await result.current.resumeLesson(POINT);
    await waitFor(() => expect(result.current.state.lesson).not.toBeNull());
    expect(result.current.state.answer).toBeNull();
    expect(result.current.state.phase).not.toBe("answering");
  });

  it("costs no model call", async () => {
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));
    const { result } = renderHook(() => useClassroom());

    await result.current.resumeLesson(POINT);
    expect(streamModule.streamLessonEvents).not.toHaveBeenCalled();
  });
});

describe("a class that cannot be resumed", () => {
  it("answers 'gone' for a 404, so the caller starts a new one", async () => {
    snapshot.mockResolvedValue(null);
    const { result } = renderHook(() => useClassroom());

    await expect(result.current.resumeLesson(POINT)).resolves.toBe("gone");
    expect(result.current.state.phase).not.toBe("error");
  });

  /**
   * Told apart from a 404 on purpose. The gesture gate calls `reset()` on every real browser
   * load, which aborts this fetch; read as "that lesson has ended" it would buy a paid lesson
   * for a screen that has already moved on.
   */
  it("answers 'aborted' when the screen reset during the fetch", async () => {
    snapshot.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          setTimeout(() => reject(new DOMException("aborted", "AbortError")), 0);
        }),
    );
    const { result } = renderHook(() => useClassroom());

    const resuming = result.current.resumeLesson(POINT);
    result.current.reset();
    await expect(resuming).resolves.toBe("aborted");
  });

  it("answers 'failed' and shows the error when the server is down", async () => {
    snapshot.mockRejectedValue(new Error("connection refused"));
    const { result } = renderHook(() => useClassroom());

    await expect(result.current.resumeLesson(POINT)).resolves.toBe("failed");
    await waitFor(() => expect(result.current.state.phase).toBe("error"));
  });

  /**
   * The language the failure is explained in, read when it happens rather than when the callback
   * was built (C4). `resumeLesson` is listed in `useClassStart`'s effect deps, so it holds the
   * catalog through a ref; this is the behaviour that ref has to preserve.
   *
   * The rejection is DEFERRED deliberately: a synchronous one lands before the re-render that
   * updates the ref, and the test would pass for the wrong reason. With no lesson on screen the
   * message goes to `state.error` rather than the transcript (`reducer.ts:155-160`).
   */
  it("explains a failed resume in the language just chosen", async () => {
    let fail!: () => void;
    snapshot.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = () => reject(new Error("connection refused"));
      }),
    );
    const { result } = renderHook(
      () => ({ classroom: useClassroom(), setLang: useSetLang() }),
      langWrapper,
    );

    let resuming!: Promise<unknown>;
    act(() => {
      resuming = result.current.classroom.resumeLesson(POINT);
      result.current.setLang("hi");
    });
    await act(async () => {
      fail();
      await resuming;
    });

    const shown = result.current.classroom.state.error?.message;
    expect(shown).toBe(strings("hi").classroom.apiGeneric);
    expect(shown).not.toBe(strings("en").classroom.apiGeneric);
  });
});
