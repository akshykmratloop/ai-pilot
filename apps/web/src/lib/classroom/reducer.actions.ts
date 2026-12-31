import type { ErrorCode, LessonPlan, LessonStep, Level } from "@aipilot/protocol";
import type { VisualSlot } from "./types";

// Action types
export interface StreamStartedAction {
  type: "stream_started";
}

export interface StreamEndedAction {
  type: "stream_ended";
}

export interface PlanStartedAction {
  type: "plan_started";
  lessonId: string;
  topic: string;
  level: Level;
}

/** One step, arriving before the plan it belongs to; the opener sends step 0 this way. */
export interface PlanStepAction {
  type: "plan_step";
  step: LessonStep;
}

export interface PlanAction {
  type: "plan";
  plan: LessonPlan;
}

export interface StepVisualAction {
  type: "step_visual";
  stepIndex: number;
  visual: VisualSlot;
}

export interface AnswerAction {
  type: "answer";
  narration: string;
  caption: string;
  insertAfterStep: number | null;
  hasVisual: boolean;
}

export interface DoneAction {
  type: "done";
}

export interface ErrorAction {
  type: "error";
  code: ErrorCode;
  message: string;
}

export interface StudentAskedAction {
  type: "student_asked";
  question: string;
}

export interface GoToAction {
  type: "goto";
  index: number;
}

export interface NextAction {
  type: "next";
}

export interface PreviousAction {
  type: "previous";
}

export interface PauseAction {
  type: "pause";
}

export interface ResumeAction {
  type: "resume";
}

export interface AnswerFinishedAction {
  type: "answer_finished";
}

export interface RequestFailedAction {
  type: "request_failed";
  error: Error;
  userMessage: string;
  code: ErrorCode;
}

export interface ResetAction {
  type: "reset";
}

export type ClassroomAction =
  | StreamStartedAction
  | StreamEndedAction
  | PlanStartedAction
  | PlanStepAction
  | PlanAction
  | StepVisualAction
  | AnswerAction
  | DoneAction
  | ErrorAction
  | StudentAskedAction
  | GoToAction
  | NextAction
  | PreviousAction
  | PauseAction
  | ResumeAction
  | AnswerFinishedAction
  | RequestFailedAction
  | ResetAction;

// Action creators
export const actions = {
  streamStarted: (): StreamStartedAction => ({ type: "stream_started" }),
  streamEnded: (): StreamEndedAction => ({ type: "stream_ended" }),
  planStarted: (lessonId: string, topic: string, level: Level): PlanStartedAction => ({
    type: "plan_started",
    lessonId,
    topic,
    level,
  }),
  planStep: (step: LessonStep): PlanStepAction => ({ type: "plan_step", step }),
  plan: (plan: LessonPlan): PlanAction => ({ type: "plan", plan }),
  stepVisual: (stepIndex: number, visual: VisualSlot): StepVisualAction => ({
    type: "step_visual",
    stepIndex,
    visual,
  }),
  answer: (
    narration: string,
    caption: string,
    insertAfterStep: number | null,
    hasVisual: boolean,
  ): AnswerAction => ({
    type: "answer",
    narration,
    caption,
    insertAfterStep,
    hasVisual,
  }),
  done: (): DoneAction => ({ type: "done" }),
  error: (code: ErrorCode, message: string): ErrorAction => ({
    type: "error",
    code,
    message,
  }),
  studentAsked: (question: string): StudentAskedAction => ({
    type: "student_asked",
    question,
  }),
  goto: (index: number): GoToAction => ({ type: "goto", index }),
  next: (): NextAction => ({ type: "next" }),
  previous: (): PreviousAction => ({ type: "previous" }),
  pause: (): PauseAction => ({ type: "pause" }),
  resume: (): ResumeAction => ({ type: "resume" }),
  answerFinished: (): AnswerFinishedAction => ({ type: "answer_finished" }),
  requestFailed: (
    error: Error,
    userMessage: string,
    code: ErrorCode = "internal_error",
  ): RequestFailedAction => ({ type: "request_failed", error, userMessage, code }),
  reset: (): ResetAction => ({ type: "reset" }),
};
