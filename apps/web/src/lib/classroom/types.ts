import { CreateLessonRequestSchema } from "@aipilot/protocol";
import type { BoardItem, ErrorCode, LangCode, LessonStep, Level, StyleId } from "@aipilot/protocol";
import type { z } from "zod";
import type { ResumePoint } from "./resume";
import type { ResumeOutcome } from "./useLessonResume";

/**
 * What `startLesson` is given, derived from the protocol schema rather than restated.
 *
 * `z.input`, not `z.infer`: `topic` is a `boundedText` whose pipe ends in `.transform(cleanText)`
 * and `level` carries `.default("primary")`, so the parsed OUTPUT is not what a caller hands in.
 * Deriving it means task 1.6's `lang` and 1.7's `style` are added to the schema ONCE and every
 * call site is type-checked against them — where a hand-written twin would have to be edited in
 * step, and a drift would surface as a runtime "Invalid lesson request" instead of a build error.
 */
export type StartLessonOptions = z.input<typeof CreateLessonRequestSchema>;

/** Named so `askQuestion`'s second argument has one definition instead of two inline copies. */
export interface AskOptions {
  deeper?: boolean;
}

/**
 * `repaired` marks a picture that was already regenerated once after a runtime crash; it is
 * never retried.
 *
 * `pending.visualId` is nullable and `failed.visualId` is not, and the asymmetry is real:
 * `reducer.plan.ts` opens a pending slot for every step the plan brings, before anything has
 * been asked of the visual model, so there is no id to put there yet. A failure always has
 * one — the server mints the id before it calls the model, which is the whole point of
 * `board_item_failed` carrying it.
 */
export type VisualSlot =
  | { state: "pending"; visualId: string | null }
  | { state: "ready"; item: BoardItem; repaired?: boolean }
  | { state: "failed"; visualId: string };

export type ClassroomPhase =
  | "idle" // nothing started
  | "planning" // request sent, waiting for the plan
  | "teaching" // plan received; the player is (or may be) narrating
  | "paused"
  | "answering" // the teacher is replying to a raised hand
  | "finished" // last step done
  | "error";

export interface ChatMessage {
  id: string;
  role: "student" | "teacher";
  text: string;
}

/** The teacher's reply to a raised hand. `visual: null` means this answer has no picture. */
export interface AnswerState {
  narration: string;
  caption: string;
  insertAfterStep: number | null;
  visual: VisualSlot | null;
}

export interface ClassroomError {
  code: ErrorCode;
  message: string;
}

/**
 * The lesson as the class knows it so far. The opener sends step 0 before the planner has
 * written a title, so the partial form is a step list with no title rather than a
 * `LessonPlan` with an invented one. `ClassroomState.planComplete` says which form this is.
 */
export interface ClassroomLesson {
  /** The plan's title; null while only the opener's steps are known (the board shows the topic). */
  title: string | null;
  /** Every step known so far, ordered by `index` and never sparse. */
  steps: LessonStep[];
}

export interface ClassroomState {
  phase: ClassroomPhase;
  /** Minted by the server and announced in `plan_started`, so it exists before the plan does. */
  lessonId: string | null;
  topic: string;
  level: Level;
  /** Grows as steps arrive; null until the first `plan_step` (or the whole plan) lands. */
  lesson: ClassroomLesson | null;
  /** True once the whole plan has arrived; until then `lesson.steps` may still grow. */
  planComplete: boolean;
  /**
   * The narration finished the last known step while the plan was still arriving. The class
   * holds its position instead of declaring itself finished, and moves on when the next
   * step lands.
   */
  pendingAdvance: boolean;
  /** Keyed by step index; a picture may arrive before its step does, and is kept. */
  visuals: Record<number, VisualSlot>;
  currentStep: number;
  answer: AnswerState | null;
  /** Where to return once an answer has been given (a question can arrive after the lesson ended). */
  resumePhase: "teaching" | "finished";
  chat: ChatMessage[];
  error: ClassroomError | null;
  /** True while an SSE request is open. */
  streaming: boolean;
  /**
   * The language the class is being taught in NOW, announced by `plan_started` and changed by
   * a mid-class switch. Separate from the UI language in `LangProvider`: the chrome switches the
   * moment the student presses the chip, while the lesson only switches once the server has
   * re-planned it, and for the seconds in between the two genuinely disagree.
   */
  lang: LangCode;
  /**
   * Where a mid-class switch happened, and what the class was in before it.
   *
   * Null until a switch. Steps BELOW `fromStepIndex` were taught in `previousLang` and keep
   * their original words and pictures, so the rail marks them — without this the student sees
   * three English steps in a lesson the header calls Hindi and has no way to know why.
   */
  langChip: { fromStepIndex: number; previousLang: LangCode } | null;
}

export interface ClassroomActions {
  startLesson(options: StartLessonOptions): Promise<void>;
  /**
   * Put the student back into a class they were already in, with no model call (K8).
   *
   * Takes the remembered point rather than an id, because the step the student had reached is
   * part of resuming and only the client knows it — the server records the class, not the place
   * in it. `ResumeOutcome` is four values rather than a boolean; `useLessonResume.ts` says why.
   */
  resumeLesson(point: ResumePoint): Promise<ResumeOutcome>;
  /** Aborts any in-flight answer, sends the question, and moves to phase "answering". */
  askQuestion(question: string, options?: AskOptions): Promise<void>;
  /**
   * Teach the rest of the class in `lang`, from the step the student is on.
   *
   * Resolves when the replacement has streamed in. The UI language is the caller's to change —
   * `LanguageSwitch` does both — because the chrome should answer the press immediately.
   */
  changeLanguage(lang: LangCode): Promise<void>;
  goToStep(index: number): void;
  next(): void;
  previous(): void;
  pause(): void;
  resume(): void;
  /** The player calls this when the answer narration has finished: clears `answer`, returns to "teaching". */
  finishAnswer(): void;
  /**
   * The picture on the board crashed in the browser: redraw it once, else fall back to
   * narration only. Addressed by picture, not by step — an answer's picture carries the index
   * of the step it sits after, so an index alone cannot say which of the two crashed. null is
   * accepted so the board can report a crash without first proving a picture was named.
   */
  repairVisual(visualId: string | null, errorMessage: string): Promise<void>;
  /**
   * Draw the picture on screen again in another style (E4).
   *
   * Takes the ITEM, not an id: the look being replaced lives on the item, and so does the origin
   * that decides which slot the new picture lands in. null is accepted so a control can be wired
   * to the stage before anything has been drawn on it.
   */
  restyleVisual(item: BoardItem | null, style: StyleId): Promise<void>;
  /** The picture currently being restyled, so a control can show busy without the board moving. */
  restyling: string | null;
  /**
   * A restyle that produced nothing. Deliberately NOT part of the board state: the picture the
   * student had is still on screen and must stay there, so this is chrome, not a slot.
   */
  restyleFailed: boolean;
  /** Aborts streams and returns to the initial idle state. */
  reset(): void;
}

export type UseClassroom = () => { state: ClassroomState } & ClassroomActions;
