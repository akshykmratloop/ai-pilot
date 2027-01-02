import type { LangCode, LessonStep, Level } from "@aipilot/protocol";
import type { Caption } from "./useCaptionTrack";
import type {
  ChatMessage,
  ClassroomPhase,
  ClassroomState,
  VisualSlot,
} from "@/lib/classroom/types";

/** How Aria (the teacher avatar) should look right now. */
export type TeacherMood = "idle" | "speaking" | "listening" | "thinking";

export interface OpeningCardProps {
  title: string;
  note: string;
}

export interface BlackboardStageProps {
  /** null = no step yet (plan still loading). */
  slot: VisualSlot | null;
  /** Written in chalk while there is no picture; null falls back to a skeleton. */
  opening?: OpeningCardProps | null;
  /** Short line shown over the bottom of the board. */
  caption: string | null;
  /**
   * The narration sentence being spoken, which fires the scene's `@s<N>` verbs. -1 fires nothing.
   *
   * Its own prop rather than read off `caption`: that field is the caption TEXT, and the `Caption`
   * object carrying `activeSentence` goes to `TeacherPanelProps` and never reaches the board.
   */
  cueSentence?: number;
  /** Freezes animation inside the board. */
  paused: boolean;
  /** Reported at most once per visual (forwarded from the sandbox). */
  onRuntimeError?: (message: string) => void;
  /** Fired when the sandbox reports it has drawn — the real board-readiness signal. */
  onVisualReady?: () => void;
  /** R4 floor input: the floor is per level AND per language, and the frame knows neither. */
  level: Level;
  /** Changing it clears the persistent frame's scene store; it never rebuilds the frame. */
  lessonId: string | null;
  /** The lesson's language, for the frame's opening attributes; each scene carries its own. */
  lang: LangCode;
  className?: string;
}

export interface TeacherPanelProps {
  mood: TeacherMood;
  /** The step's sentences and where Aria has got to; null before anything is said. */
  caption: Caption | null;
  stepTitle: string | null;
  /** Shown instead of speech while the plan is loading. */
  isPlanning: boolean;
  /**
   * The browser has no voice for this lesson's language, so Aria is read, not heard.
   *
   * Required rather than optional-with-a-false-default on purpose: a future surface that renders
   * this panel and forgets the flag would silently drop the one sentence explaining why a Hindi
   * lesson makes no sound, and silence is exactly what the student is already confused by.
   */
  voiceMissing: boolean;
  className?: string;
}

export interface StepRailProps {
  steps: ReadonlyArray<Pick<LessonStep, "index" | "title">>;
  visuals: Readonly<Record<number, VisualSlot>>;
  currentStep: number;
  /** Set only after a mid-class language switch; see `ClassroomState.langChip`. */
  langChip: ClassroomState["langChip"];
  onSelect: (index: number) => void;
  className?: string;
}

export interface ChatDockProps {
  messages: ReadonlyArray<ChatMessage>;
  /** Disables sending (no lesson yet). */
  disabled: boolean;
  /** The teacher is working on an answer. */
  isBusy: boolean;
  /** Live microphone transcript while the student speaks. */
  interim: string;
  onSend: (question: string) => void;
  className?: string;
}

export interface ControlBarProps {
  phase: ClassroomPhase;
  isPlaying: boolean;
  canPrevious: boolean;
  canNext: boolean;
  isMuted: boolean;
  isListening: boolean;
  canListen: boolean;
  canSpeak: boolean;
  disabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onRaiseHand: () => void;
  onExplainDeeper: () => void;
  className?: string;
}
