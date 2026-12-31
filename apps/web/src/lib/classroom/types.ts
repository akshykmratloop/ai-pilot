import type { ErrorCode, LessonPlan, Level, StepVisual } from "@aipilot/protocol";

/** `repaired` marks a picture that was already regenerated once after a runtime crash; it is never retried. */
export type VisualSlot =
  | { state: "pending" }
  | { state: "ready"; visual: StepVisual; repaired?: boolean }
  | { state: "failed" };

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

export interface ClassroomState {
  phase: ClassroomPhase;
  /** Minted by the server and announced in `plan_started`, so it exists before the plan does. */
  lessonId: string | null;
  topic: string;
  level: Level;
  lesson: LessonPlan | null;
  /** Keyed by step index; entries exist only for steps in the plan. */
  visuals: Record<number, VisualSlot>;
  currentStep: number;
  answer: AnswerState | null;
  /** Where to return once an answer has been given (a question can arrive after the lesson ended). */
  resumePhase: "teaching" | "finished";
  chat: ChatMessage[];
  error: ClassroomError | null;
  /** True while an SSE request is open. */
  streaming: boolean;
}

export interface ClassroomActions {
  startLesson(topic: string, level: Level): Promise<void>;
  /** Aborts any in-flight answer, sends the question, and moves to phase "answering". */
  askQuestion(question: string, options?: { deeper?: boolean }): Promise<void>;
  goToStep(index: number): void;
  next(): void;
  previous(): void;
  pause(): void;
  resume(): void;
  /** The player calls this when the answer narration has finished: clears `answer`, returns to "teaching". */
  finishAnswer(): void;
  /** The picture on the board crashed in the browser: redraw it once, else fall back to narration only. */
  repairVisual(stepIndex: number, errorMessage: string): Promise<void>;
  /** Aborts streams and returns to the initial idle state. */
  reset(): void;
}

export type UseClassroom = () => { state: ClassroomState } & ClassroomActions;
