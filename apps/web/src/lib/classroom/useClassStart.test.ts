import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as lessonsApi from "../api/lessons";
import * as streamModule from "../sse/stream";
import { recallLesson, rememberLesson } from "./resume";
import { useClassStart, type ClassStartOptions } from "./useClassStart";
import { useClassroom } from "./useClassroom";
import { createTwoStepPlan, mockPlan, mockSnapshot } from "./useClassroom.testkit";

/**
 * Whether the classroom resumes a class or buys one (K8, task 1.12).
 *
 * Every test here is about money or about the C2 defect. A resume that silently fails costs a
 * paid lesson on every reload; a resume that fires when the student asked for a NEW class hands
 * them the old one instead.
 */

const OPTIONS: ClassStartOptions = {
  topic: "Photosynthesis",
  level: "primary",
  lang: "en",
  awaitingStart: false,
};

const POINT = {
  lessonId: mockPlan.lessonId,
  step: 1,
  topic: "Photosynthesis",
  level: "primary" as const,
};

let snapshot: ReturnType<typeof vi.spyOn>;

function harness(options = OPTIONS) {
  return renderHook(() => {
    const classroom = useClassroom();
    useClassStart(classroom, options);
    return classroom;
  });
}

/** Every `POST /v1/lessons` this render issued — the thing that costs money. */
const lessonPosts = () =>
  vi
    .mocked(streamModule.streamLessonEvents)
    .mock.calls.filter(([request]) => request.path === "/v1/lessons");

beforeEach(() => {
  window.sessionStorage.clear();
  snapshot = vi.spyOn(lessonsApi, "fetchLessonSnapshot");
  vi.spyOn(streamModule, "streamLessonEvents").mockImplementation(() =>
    (async function* () {
      yield { type: "done" as const };
    })(),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("with nothing remembered", () => {
  it("starts a lesson, exactly as it did before resume existed", async () => {
    harness();
    await waitFor(() => expect(lessonPosts()).toHaveLength(1));
    expect(snapshot).not.toHaveBeenCalled();
  });
});

describe("with a class remembered", () => {
  it("resumes it and buys nothing", async () => {
    rememberLesson(POINT);
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));

    const { result } = harness();
    await waitFor(() => expect(result.current.state.lesson).not.toBeNull());
    expect(lessonPosts()).toEqual([]);
    expect(result.current.state.currentStep).toBe(1);
  });

  /** The defect this whole task is about: a reload used to cost a second plan and eight pictures. */
  it("issues no POST at all when the resume succeeds", async () => {
    rememberLesson(POINT);
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));

    harness();
    await waitFor(() => expect(snapshot).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(lessonPosts()).toEqual([]);
  });

  it("starts a new one when that class has ended, and forgets the old key", async () => {
    rememberLesson(POINT);
    snapshot.mockResolvedValue(null);

    harness();
    await waitFor(() => expect(lessonPosts()).toHaveLength(1));
    expect(recallLesson()?.lessonId).not.toBe(POINT.lessonId);
  });

  it("does not resume it for a different topic in the same tab", async () => {
    rememberLesson(POINT);

    harness({ ...OPTIONS, topic: "Gravity" });
    await waitFor(() => expect(lessonPosts()).toHaveLength(1));
    expect(snapshot).not.toHaveBeenCalled();
  });

  it("does not resume it for a different level", async () => {
    rememberLesson(POINT);

    harness({ ...OPTIONS, level: "senior" });
    await waitFor(() => expect(lessonPosts()).toHaveLength(1));
    expect(snapshot).not.toHaveBeenCalled();
  });

  /**
   * M8b. The gesture gate flips `awaitingStart` on every real browser load, which re-runs this
   * effect and resets mid-fetch. An abort read as "that lesson has ended" would buy a paid lesson
   * for a screen that has already moved on.
   */
  it("buys nothing when the screen resets while the snapshot is still in flight", async () => {
    rememberLesson(POINT);
    snapshot.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          setTimeout(() => reject(new DOMException("aborted", "AbortError")), 5);
        }),
    );

    const { result, unmount } = harness();
    await waitFor(() => expect(snapshot).toHaveBeenCalled());
    result.current.reset();
    await new Promise((resolve) => setTimeout(resolve, 20));
    unmount();
    expect(lessonPosts()).toEqual([]);
  });
});

describe("waiting for the start gesture", () => {
  it("neither resumes nor starts until the student presses Start", async () => {
    rememberLesson(POINT);
    harness({ ...OPTIONS, awaitingStart: true });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(snapshot).not.toHaveBeenCalled();
    expect(lessonPosts()).toEqual([]);
  });

  /**
   * **The C2 regression test.** `ClassroomScreen`'s start effect calls `reset()` from its cleanup,
   * and on every real browser load that cleanup runs — `hasGesture()` is false, `awaitingStart`
   * flips, the effect re-runs. The first version of this task had `reset()` forget the lesson,
   * which wiped the key before the Start press, on every single load, so resume could never have
   * fired at all. `reset()` must not touch the stored point, and nothing else may either.
   */
  it("still remembers the class after the gate has reset the screen", async () => {
    rememberLesson(POINT);
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));

    const { result, rerender, unmount } = harness({ ...OPTIONS, awaitingStart: true });
    result.current.reset();
    rerender();
    unmount();

    expect(recallLesson()).toEqual(POINT);
  });
});

describe("remembering where the student is", () => {
  it("writes the class down as soon as the server names it", async () => {
    snapshot.mockResolvedValue(null);
    vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
      (async function* () {
        yield {
          type: "plan_started" as const,
          lessonId: mockPlan.lessonId,
          topic: "Photosynthesis",
          level: "primary" as const,
          lang: "en" as const,
          style: "auto" as const,
        };
        yield { type: "done" as const };
      })(),
    );

    harness();
    await waitFor(() => expect(recallLesson()?.lessonId).toBe(mockPlan.lessonId));
    expect(recallLesson()).toMatchObject({ step: 0, topic: "Photosynthesis", level: "primary" });
  });

  /**
   * The defect the runner caught on `3148279`, and the reason every field of the point is read
   * from the state.
   *
   * While the screen's topic prop changes, `lessonId` still names the PREVIOUS class for one
   * render. Stamping the prop's topic onto it wrote "this Volcanoes class is lesson <the
   * Photosynthesis one>", and the next decision matched its own mistake and resumed it — handing
   * the student the old class under the new title. A dev server answering 404 hid it locally.
   */
  it("does not stamp a new topic onto the class the student is leaving", async () => {
    vi.mocked(streamModule.streamLessonEvents).mockImplementation(() =>
      (async function* () {
        yield {
          type: "plan_started" as const,
          lessonId: mockPlan.lessonId,
          topic: "Photosynthesis",
          level: "primary" as const,
          lang: "en" as const,
          style: "auto" as const,
        };
        yield { type: "done" as const };
      })(),
    );
    const { rerender } = renderHook(
      (options: ClassStartOptions) => {
        const classroom = useClassroom();
        useClassStart(classroom, options);
        return classroom;
      },
      { initialProps: OPTIONS },
    );
    await waitFor(() => expect(recallLesson()?.topic).toBe("Photosynthesis"));

    rerender({ ...OPTIONS, topic: "Volcanoes" });

    await waitFor(() => expect(lessonPosts()).toHaveLength(2));
    expect(snapshot).not.toHaveBeenCalled();
  });

  /**
   * An effect on `currentStep`, not a write inside `goToStep`: `next`, `previous` and the
   * player's own advance at the end of a step all move the position, and only the effect sees
   * all of them.
   */
  it("follows the student from step to step", async () => {
    rememberLesson(POINT);
    snapshot.mockResolvedValue(mockSnapshot(createTwoStepPlan()));

    const { result } = harness();
    await waitFor(() => expect(result.current.state.lesson).not.toBeNull());
    result.current.previous();
    await waitFor(() => expect(recallLesson()?.step).toBe(0));
  });
});
