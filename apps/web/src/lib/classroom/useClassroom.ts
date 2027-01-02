"use client";

import {
  AskQuestionRequestSchema,
  ChangeLanguageRequestSchema,
  CreateLessonRequestSchema,
  type LangCode,
} from "@aipilot/protocol";
import { useCallback, useEffect, useReducer, useRef, type MutableRefObject } from "react";
import { errorCodeFor, userMessageFor } from "../api/errors";
import { useStrings } from "../i18n";
import { LESSON_SCOPE, beginRun, mark } from "../perf/marks";
import { streamLessonEvents } from "../sse/stream";
import { toAction, type StreamKind } from "./fromEvent";
import { actions, classroomReducer, initialClassroomState } from "./reducer";
import type { AskOptions, ClassroomState, StartLessonOptions, UseClassroom } from "./types";
import { useLessonResume } from "./useLessonResume";
import { useVisualRepair } from "./useVisualRepair";
import { useVisualRestyle } from "./useVisualRestyle";

type StreamRef = MutableRefObject<AbortController | null>;

export type { StreamKind };

export const useClassroom: UseClassroom = () => {
  const copy = useStrings().classroom;
  const [state, dispatch] = useReducer(classroomReducer, initialClassroomState());
  const stateRef = useRef<ClassroomState>(state);
  const lessonStreamRef: StreamRef = useRef(null);
  const answerStreamRef: StreamRef = useRef(null);

  /**
   * The copy catalog through a ref, for the same reason `stateRef` exists above — and this one
   * is load-bearing for requirement C4.
   *
   * `useStrings()` re-memoises per language, so closing over `copy` gave `run`, `startLesson` and
   * `askQuestion` a new identity on every language switch. `useClassStart`'s effect lists those
   * callbacks, so it re-ran on every press, and its cleanup called `reset()` — aborting the
   * `/language` stream that the press had just sent and clearing `langChip`. When the resume that
   * followed answered "gone", it bought a second PAID lesson. Measured, not argued:
   * `useClassStart.language.test.ts` recorded two `POST /v1/lessons` for one press before this ref
   * existed, and `ClassroomScreen.effect.test.tsx` recorded the same through a real button click.
   *
   * Read only inside the callbacks, never during render, so a ref is the correct tool rather than
   * a compromise — and a read at the moment of failure is fresher than the closure was, which is
   * what `onLanguageChange` asks for: the reason in the language the student just chose.
   */
  const copyRef = useRef(copy);

  useEffect(() => {
    stateRef.current = state;
    copyRef.current = copy;
  });

  const { resumeLesson } = useLessonResume(dispatch, lessonStreamRef);
  const { repairVisual, abortRepairs } = useVisualRepair(stateRef, dispatch);
  const { restyleVisual, abortRestyles, restyling, restyleFailed } = useVisualRestyle(
    stateRef,
    dispatch,
  );

  useEffect(() => {
    return () => {
      lessonStreamRef.current?.abort();
      answerStreamRef.current?.abort();
    };
  }, []);

  const run = useCallback(
    async (ref: StreamRef, path: string, body: Record<string, unknown>, kind: StreamKind) => {
      ref.current?.abort();
      const controller = new AbortController();
      ref.current = controller;
      dispatch(actions.streamStarted());
      // Marked here rather than in `toAction`, which sees one event at a time and so cannot
      // tell the FIRST `plan_step` from the fourth. This is the mark that means "the child
      // has been taught something"; `plan-received` now means "the plan is complete".
      let firstStepMarked = false;
      try {
        for await (const event of streamLessonEvents({ path, body, signal: controller.signal })) {
          if (controller.signal.aborted) return;
          if (kind === "lesson" && event.type === "plan_step" && !firstStepMarked) {
            firstStepMarked = true;
            mark("first-step-received", LESSON_SCOPE);
          }
          const action = toAction(event, kind);
          if (action) dispatch(action);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        dispatch(
          actions.requestFailed(
            error instanceof Error ? error : new Error(String(error)),
            userMessageFor(error, copyRef.current),
            errorCodeFor(error),
            // Which stream broke. A question and a lesson hold separate AbortControllers, so
            // only the reducer can know whether the board's unfinished pictures died with this.
            kind,
          ),
        );
      } finally {
        // A newer request owns the flag now; only the current stream may clear it.
        if (ref.current === controller) {
          ref.current = null;
          dispatch(actions.streamEnded());
        }
      }
    },
    [],
  );

  const startLesson = useCallback(
    async (options: StartLessonOptions): Promise<void> => {
      answerStreamRef.current?.abort();
      answerStreamRef.current = null;
      dispatch(actions.reset());
      // Re-bases the timing epoch and clears the marks it re-bases, so a retry cannot
      // pair a fresh board against the abandoned attempt's text and report a negative.
      beginRun();
      const request = CreateLessonRequestSchema.safeParse(options);
      if (!request.success) {
        dispatch(
          actions.requestFailed(
            new Error("Invalid lesson request"),
            copyRef.current.invalidTopic,
            "invalid_request",
            // The class this would have started; `reset()` above already emptied the board, so
            // abandoning pending pictures here is a no-op rather than a second meaning.
            "lesson",
          ),
        );
        return;
      }
      await run(lessonStreamRef, "/v1/lessons", request.data, "lesson");
    },
    [run],
  );

  const askQuestion = useCallback(
    async (question: string, options?: AskOptions): Promise<void> => {
      // A partial lesson carries no plan, so the id comes from the state the server minted it into.
      const { lesson, lessonId, currentStep } = stateRef.current;
      if (!lesson || !lessonId) return;
      const request = AskQuestionRequestSchema.safeParse({
        question,
        currentStepIndex: currentStep,
        deeper: options?.deeper ?? false,
      });
      if (!request.success) {
        dispatch(
          actions.requestFailed(
            new Error("Invalid question"),
            copyRef.current.invalidQuestion,
            "invalid_request",
            // "answer", and this is the one that must not be got wrong: the student typed a
            // question the schema rejected WHILE a lesson may still be streaming its pictures.
            // Calling this a lesson failure would blank a class that is about to arrive.
            "answer",
          ),
        );
        return;
      }
      dispatch(actions.studentAsked(request.data.question));
      await run(answerStreamRef, `/v1/lessons/${lessonId}/questions`, request.data, "answer");
    },
    [run],
  );

  /**
   * Teach the rest of the class in another language, from where the student is standing.
   *
   * It runs on the LESSON stream ref, not the answer one: the replacement plan supersedes the
   * class being taught, so a plan still streaming in must be abandoned rather than raced — two
   * planners writing into one step list is how a lesson ends up with two step 3s.
   */
  const changeLanguage = useCallback(
    async (lang: LangCode): Promise<void> => {
      const { lessonId, currentStep, lang: current } = stateRef.current;
      if (!lessonId || lang === current) return;
      const request = ChangeLanguageRequestSchema.safeParse({ lang, fromStepIndex: currentStep });
      if (!request.success) return;
      await run(lessonStreamRef, `/v1/lessons/${lessonId}/language`, request.data, "language");
    },
    [run],
  );

  const reset = useCallback((): void => {
    lessonStreamRef.current?.abort();
    answerStreamRef.current?.abort();
    lessonStreamRef.current = null;
    answerStreamRef.current = null;
    abortRepairs();
    abortRestyles();
    dispatch(actions.reset());
  }, [abortRepairs, abortRestyles]);

  const goToStep = useCallback((index: number) => dispatch(actions.goto(index)), []);
  const next = useCallback(() => dispatch(actions.next()), []);
  const previous = useCallback(() => dispatch(actions.previous()), []);
  const pause = useCallback(() => dispatch(actions.pause()), []);
  const resume = useCallback(() => dispatch(actions.resume()), []);
  const finishAnswer = useCallback(() => dispatch(actions.answerFinished()), []);

  return {
    state,
    startLesson,
    resumeLesson,
    askQuestion,
    changeLanguage,
    goToStep,
    next,
    previous,
    pause,
    resume,
    finishAnswer,
    repairVisual,
    restyleVisual,
    restyling,
    restyleFailed,
    reset,
  };
};
