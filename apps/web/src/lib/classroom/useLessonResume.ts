"use client";

import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject } from "react";
import { fetchLessonSnapshot } from "../api/lessons";
import { errorCodeFor, userMessageFor } from "../api/errors";
import { useStrings } from "../i18n";
import { toAction } from "./fromEvent";
import type { ClassroomAction } from "./reducer.actions";
import { actions } from "./reducer.actions";
import type { ResumePoint } from "./resume";

/**
 * Putting a student back into the class they were already in (K8, task 1.12).
 *
 * A hook of its own beside `useVisualRepair` and `useVisualRestyle`, because `useClassroom.ts` has
 * no room for a fetch, a replay and an abort of its own.
 *
 * **No `beginRun()` and no timing marks.** The student was taught minutes ago, so a
 * `first-step-received` mark on a replay would report a first picture that never happened — the
 * same reason the `"language"` stream kind already carries.
 */

/**
 * What happened, in four outcomes rather than a boolean.
 *
 * Only `"gone"` means "start a new class". `"aborted"` has to be told apart from it or the
 * gesture-gate flip — which calls `reset()` and aborts this fetch on every real browser load —
 * would be read as "that lesson has ended" and buy a paid lesson for a screen that has already
 * moved on. `"failed"` keeps the error on screen with a retry rather than silently paying.
 */
export type ResumeOutcome = "resumed" | "gone" | "aborted" | "failed";

export interface UseLessonResume {
  resumeLesson(point: ResumePoint): Promise<ResumeOutcome>;
}

export function useLessonResume(
  dispatch: Dispatch<ClassroomAction>,
  streamRef: MutableRefObject<AbortController | null>,
): UseLessonResume {
  const copy = useStrings().classroom;

  /**
   * Through a ref, and for the same C4 reason as `useClassroom`'s `copyRef`.
   *
   * `resumeLesson` is listed in `useClassStart`'s effect deps, so closing over a catalog that
   * re-memoises per language made a language press re-run the one effect that can buy a lesson.
   * Read only in the catch below, never during render.
   */
  const copyRef = useRef(copy);
  useEffect(() => {
    copyRef.current = copy;
  });

  const resumeLesson = useCallback(
    async (point: ResumePoint): Promise<ResumeOutcome> => {
      // The lesson ref, so the screen's own cleanup can abort a resume exactly as it aborts a
      // lesson — and so a resume and a lesson can never both be writing into the step list.
      streamRef.current?.abort();
      const controller = new AbortController();
      streamRef.current = controller;
      dispatch(actions.streamStarted());
      try {
        const snapshot = await fetchLessonSnapshot(point.lessonId, controller.signal);
        if (controller.signal.aborted) return "aborted";
        if (!snapshot) return "gone";
        for (const event of snapshot.events) {
          const action = toAction(event, "lesson");
          if (action) dispatch(action);
        }
        dispatch(actions.chatRestored(snapshot.history));
        // BEFORE `streamEnded`, deliberately: dispatched after, the class would render one frame
        // at step 0 in `teaching` and the player could start narrating step 0 before the jump.
        dispatch(actions.goto(point.step));
        return "resumed";
      } catch (error) {
        if (controller.signal.aborted) return "aborted";
        dispatch(
          actions.requestFailed(
            error instanceof Error ? error : new Error(String(error)),
            userMessageFor(error, copyRef.current),
            errorCodeFor(error),
            // A resume replays a stored class down the lesson ref, so a failure here owes the
            // same pictures a fresh lesson stream would have.
            "lesson",
          ),
        );
        return "failed";
      } finally {
        // A newer request owns the ref now; only the current one may clear the flag.
        if (streamRef.current === controller) {
          streamRef.current = null;
          dispatch(actions.streamEnded());
        }
      }
    },
    [dispatch, streamRef],
  );

  return { resumeLesson };
}
