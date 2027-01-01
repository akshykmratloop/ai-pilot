"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import { useEffect } from "react";
import { forgetLesson, matchesLesson, recallLesson, rememberLesson } from "./resume";
import type { ClassroomState, StartLessonOptions, UseClassroom } from "./types";

/**
 * Deciding whether this screen resumes a class or buys a new one (K8, task 1.12).
 *
 * Lifted out of `ClassroomScreen` rather than added to it: the screen was at 175 lines against a
 * 150-line component rule, and a branch in its start effect is not the place to find out whether
 * the rule trips. The screen keeps the render; this owns the decision.
 *
 * ```
 * nothing remembered, or a different topic → startLesson        (today's path)
 * remembered and resumable                → no model call
 * remembered but the class has ended      → forget, startLesson
 * ```
 */

export interface ClassStartOptions {
  topic: string;
  level: Level;
  lang: LangCode;
  /** True while the screen is waiting for the gesture that unlocks speech; nothing runs then. */
  awaitingStart: boolean;
}

type Classroom = ReturnType<UseClassroom>;

/**
 * Remembering where the student is, as an effect on `currentStep`.
 *
 * An effect rather than a write inside `goToStep`, because `next`, `previous` and the player's
 * own advance at the end of a step ALL move the position and only the effect sees all of them.
 *
 * **Every field comes from the state, never from the screen's props**, and that is what makes the
 * point describe the class it actually names. Two faults came from taking the topic from the prop:
 *
 * - A prop topic change re-stamped the OLD lesson's id with the NEW topic, because `lessonId` is
 *   still the old class for the moment before the new one starts. The next decision then matched
 *   its own mistake and resumed Photosynthesis inside a screen headed Volcanoes. Caught by the
 *   runner on `3148279`, where it had been hidden by a dev server answering 404.
 * - `matchesLesson` compares against `cleanText(topic)`, so the stored value has to be the
 *   sanitized one. `state.topic` is the server's `plan_started.topic`, which has already been
 *   through `boundedText`; the prop is the raw URL value.
 *
 * An empty `state.topic` means no `plan_started` has arrived, so the class has not named itself
 * yet and there is nothing honest to write down.
 */
function useRemember(state: ClassroomState): void {
  const { lessonId, currentStep, topic, level } = state;
  useEffect(() => {
    if (!lessonId || !topic) return;
    rememberLesson({ lessonId, step: currentStep, topic, level });
  }, [lessonId, currentStep, topic, level]);
}

export function useClassStart(classroom: Classroom, options: ClassStartOptions): void {
  const { topic, level, lang, awaitingStart } = options;
  const { state, startLesson, resumeLesson, reset } = classroom;
  useRemember(state);

  useEffect(() => {
    if (awaitingStart) return;
    /*
     * Deferred a tick so React StrictMode's mount/unmount/mount never fires a second paid lesson
     * request, and the options object is built INSIDE the effect so the deps stay primitives —
     * a fresh identity in this array fires a PAID request per render, which is the one way this
     * screen could cost real money.
     */
    const timer = setTimeout(() => {
      void (async () => {
        const point = recallLesson();
        if (point && matchesLesson(point, topic, level)) {
          /* Anything but "gone" means do NOT also buy a lesson: "resumed" succeeded, "aborted"
             is this effect's own cleanup, and "failed" already put a retry on screen. */
          if ((await resumeLesson(point)) !== "gone") return;
        }
        // Either the key names another class or that class has ended; it names neither now.
        forgetLesson();
        const request: StartLessonOptions = { topic, level, lang };
        await startLesson(request);
      })();
    }, 0);
    return () => {
      clearTimeout(timer);
      /* Deliberately does NOT forget the lesson. This cleanup runs on every real browser load —
         the gesture gate flips `awaitingStart` and re-runs the effect — so forgetting here would
         wipe the key before the Start press and resume could never fire at all. */
      reset();
    };
  }, [topic, level, lang, startLesson, resumeLesson, reset, awaitingStart]);
}
