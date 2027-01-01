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
import { streamLessonEvents, type LessonEvent } from "../sse/stream";
import type { ClassroomAction } from "./reducer.actions";
import { actions, classroomReducer, initialClassroomState } from "./reducer";
import type { AskOptions, ClassroomState, StartLessonOptions, UseClassroom } from "./types";
import { useVisualRepair } from "./useVisualRepair";
import { useVisualRestyle } from "./useVisualRestyle";

type StreamRef = MutableRefObject<AbortController | null>;

/**
 * Which stream an event arrived on.
 *
 * A boolean was enough while only two existed. The language switch is a third: it carries
 * `plan_step` and `plan` like a lesson — they are the replacement class — but no
 * `plan_started`, and it must not re-fire the first-step timing mark, because the student was
 * taught something minutes ago and a second mark would report a first picture that never was.
 */
export type StreamKind = "lesson" | "answer" | "language";

/** Makes the switch below exhaustive at COMPILE time: a `default: return null` is what let
 *  `board_item` — and any future variant — be dropped without a word. */
function assertNever(event: never): never {
  throw new Error(`Unhandled lesson event: ${JSON.stringify(event)}`);
}

function toAction(event: LessonEvent, kind: StreamKind): ClassroomAction | null {
  // A replacement plan is still a plan; an answer's stream carries neither.
  const carriesPlan = kind === "lesson" || kind === "language";
  switch (event.type) {
    case "plan_started":
      return kind === "lesson"
        ? actions.planStarted(event.lessonId, event.topic, event.level, event.lang)
        : null;
    case "plan_step":
      return carriesPlan ? actions.planStep(event.step) : null;
    case "plan":
      if (!carriesPlan) return null;
      // Since the planner streams, this means "the plan is COMPLETE" — not "the first
      // content arrived", which it used to mean and which is now `first-step-received`.
      mark("plan-received", LESSON_SCOPE);
      return actions.plan(event.plan);
    case "board_item":
      return actions.boardItem(event.item);
    case "board_item_failed":
      return actions.boardItemFailed(event.visualId, event.stepIndex, event.origin, event.reason);
    case "answer":
      return actions.answer(event.narration, event.caption, event.insertAfterStep, event.hasVisual);
    case "done":
      return actions.done();
    case "error":
      return actions.error(event.code, event.message);
    // Ignored on purpose, and listed rather than left to a default: the server still emits the
    // unnamed pair beside the named one, and a picture it cannot name cannot be repaired.
    case "step_visual":
    case "step_visual_failed":
      return null;
    default:
      return assertNever(event);
  }
}

export const useClassroom: UseClassroom = () => {
  const copy = useStrings().classroom;
  const [state, dispatch] = useReducer(classroomReducer, initialClassroomState());
  const stateRef = useRef<ClassroomState>(state);
  const lessonStreamRef: StreamRef = useRef(null);
  const answerStreamRef: StreamRef = useRef(null);

  useEffect(() => {
    stateRef.current = state;
  });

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
            userMessageFor(error, copy),
            errorCodeFor(error),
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
    [copy],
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
            copy.invalidTopic,
            "invalid_request",
          ),
        );
        return;
      }
      await run(lessonStreamRef, "/v1/lessons", request.data, "lesson");
    },
    [run, copy],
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
            copy.invalidQuestion,
            "invalid_request",
          ),
        );
        return;
      }
      dispatch(actions.studentAsked(request.data.question));
      await run(answerStreamRef, `/v1/lessons/${lessonId}/questions`, request.data, "answer");
    },
    [run, copy],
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
