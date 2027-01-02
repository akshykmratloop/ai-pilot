import type {
  LangCode,
  BoardItem,
  ErrorCode,
  ExchangeTurn,
  LessonPlan,
  LessonStep,
  Level,
  VisualOrigin,
} from "@aipilot/protocol";
import type { StreamKind } from "./types";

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
  /** Announced at t=0, so the board's language is set before any content arrives. */
  lang: LangCode;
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

/** A picture with a name of its own. The item says where it belongs; the reducer never guesses. */
export interface BoardItemAction {
  type: "board_item";
  item: BoardItem;
}

/**
 * Generation failed for a picture that already has an id.
 *
 * `origin` is carried here although the success action reads it off the item, because a failure
 * HAS no item: without it a failed answer-picture is indistinguishable from a failure of the
 * step it sits after, and would be filed onto that step — blanking the good picture there.
 */
export interface BoardItemFailedAction {
  type: "board_item_failed";
  visualId: string;
  stepIndex: number;
  origin: VisualOrigin;
  reason: string;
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
  /** Which stream died, so the reducer knows whose pending pictures are never coming. */
  kind: StreamKind;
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
  /**
   * Which stream died. Not cosmetic: `lessonStreamRef` and `answerStreamRef` are separate
   * (`useClassroom`), so a question that fails says nothing about a lesson stream that may still
   * be mid-flight — and blanking its pictures would erase a class that is about to arrive.
   */
  kind: StreamKind;
}

export interface ResetAction {
  type: "reset";
}

/**
 * The questions and answers of a class that is being resumed (K8, task 1.12).
 *
 * Its own action rather than a replay of `student_asked` + `answer`, because those two are about
 * what is happening NOW: `answer` puts the classroom into the answering phase and hands the
 * narration to the player, which would have Aria speak an answer she gave an hour ago.
 */
export interface ChatRestoredAction {
  type: "chat_restored";
  history: readonly ExchangeTurn[];
}

export type ClassroomAction =
  | StreamStartedAction
  | StreamEndedAction
  | PlanStartedAction
  | PlanStepAction
  | PlanAction
  | BoardItemAction
  | BoardItemFailedAction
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
  | ResetAction
  | ChatRestoredAction;

// Action creators
export const actions = {
  streamStarted: (): StreamStartedAction => ({ type: "stream_started" }),
  streamEnded: (): StreamEndedAction => ({ type: "stream_ended" }),
  planStarted: (
    lessonId: string,
    topic: string,
    level: Level,
    lang: LangCode,
  ): PlanStartedAction => ({
    type: "plan_started",
    lessonId,
    topic,
    level,
    lang,
  }),
  planStep: (step: LessonStep): PlanStepAction => ({ type: "plan_step", step }),
  plan: (plan: LessonPlan): PlanAction => ({ type: "plan", plan }),
  boardItem: (item: BoardItem): BoardItemAction => ({ type: "board_item", item }),
  boardItemFailed: (
    visualId: string,
    stepIndex: number,
    origin: VisualOrigin,
    reason: string,
  ): BoardItemFailedAction => ({
    type: "board_item_failed",
    visualId,
    stepIndex,
    origin,
    reason,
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
  // `kind` is REQUIRED, with no default, deliberately. A default would make a forgotten call site
  // silently inherit one stream's failure semantics: the invalid-question path would abandon a
  // live lesson's pictures, which is the exact case this whole thread of `kind` exists to prevent.
  // Required means a missed site is a compile error instead of a frozen or blanked board.
  error: (code: ErrorCode, message: string, kind: StreamKind): ErrorAction => ({
    type: "error",
    code,
    message,
    kind,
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
    code: ErrorCode,
    kind: StreamKind,
  ): RequestFailedAction => ({ type: "request_failed", error, userMessage, code, kind }),
  reset: (): ResetAction => ({ type: "reset" }),
  chatRestored: (history: readonly ExchangeTurn[]): ChatRestoredAction => ({
    type: "chat_restored",
    history,
  }),
};
