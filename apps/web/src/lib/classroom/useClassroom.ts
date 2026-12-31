"use client";

import { AskQuestionRequestSchema, CreateLessonRequestSchema } from "@aipilot/protocol";
import { useCallback, useEffect, useReducer, useRef, type MutableRefObject } from "react";
import { errorCodeFor, userMessageFor } from "../api/errors";
import { LESSON_SCOPE, beginRun, mark } from "../perf/marks";
import { streamLessonEvents, type LessonEvent } from "../sse/stream";
import type { ClassroomAction } from "./reducer.actions";
import { actions, classroomReducer, initialClassroomState } from "./reducer";
import type { AskOptions, ClassroomState, StartLessonOptions, UseClassroom } from "./types";
import { useVisualRepair } from "./useVisualRepair";

type StreamRef = MutableRefObject<AbortController | null>;

const INVALID_TOPIC_MESSAGE = "That doesn't look like a topic I can teach. Try different words.";
const INVALID_QUESTION_MESSAGE = "I couldn't read that question. Try asking it another way.";

/** Makes the switch below exhaustive at COMPILE time: a `default: return null` is what let
 *  `board_item` — and any future variant — be dropped without a word. */
function assertNever(event: never): never {
  throw new Error(`Unhandled lesson event: ${JSON.stringify(event)}`);
}

function toAction(event: LessonEvent, isLessonStream: boolean): ClassroomAction | null {
  switch (event.type) {
    case "plan_started":
      return isLessonStream ? actions.planStarted(event.lessonId, event.topic, event.level) : null;
    case "plan_step":
      return isLessonStream ? actions.planStep(event.step) : null;
    case "plan":
      if (!isLessonStream) return null;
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
  const [state, dispatch] = useReducer(classroomReducer, initialClassroomState());
  const stateRef = useRef<ClassroomState>(state);
  const lessonStreamRef: StreamRef = useRef(null);
  const answerStreamRef: StreamRef = useRef(null);

  useEffect(() => {
    stateRef.current = state;
  });

  const { repairVisual, abortRepairs } = useVisualRepair(stateRef, dispatch);

  useEffect(() => {
    return () => {
      lessonStreamRef.current?.abort();
      answerStreamRef.current?.abort();
    };
  }, []);

  const run = useCallback(
    async (
      ref: StreamRef,
      path: string,
      body: Record<string, unknown>,
      isLessonStream: boolean,
    ) => {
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
          if (isLessonStream && event.type === "plan_step" && !firstStepMarked) {
            firstStepMarked = true;
            mark("first-step-received", LESSON_SCOPE);
          }
          const action = toAction(event, isLessonStream);
          if (action) dispatch(action);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        dispatch(
          actions.requestFailed(
            error instanceof Error ? error : new Error(String(error)),
            userMessageFor(error),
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
            INVALID_TOPIC_MESSAGE,
            "invalid_request",
          ),
        );
        return;
      }
      await run(lessonStreamRef, "/v1/lessons", request.data, true);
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
            INVALID_QUESTION_MESSAGE,
            "invalid_request",
          ),
        );
        return;
      }
      dispatch(actions.studentAsked(request.data.question));
      await run(answerStreamRef, `/v1/lessons/${lessonId}/questions`, request.data, false);
    },
    [run],
  );

  const reset = useCallback((): void => {
    lessonStreamRef.current?.abort();
    answerStreamRef.current?.abort();
    lessonStreamRef.current = null;
    answerStreamRef.current = null;
    abortRepairs();
    dispatch(actions.reset());
  }, [abortRepairs]);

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
    goToStep,
    next,
    previous,
    pause,
    resume,
    finishAnswer,
    repairVisual,
    reset,
  };
};
