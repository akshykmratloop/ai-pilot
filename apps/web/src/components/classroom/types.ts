import type { LessonStep } from "@aipilot/protocol";
import type { ChatMessage, ClassroomPhase, VisualSlot } from "@/lib/classroom/types";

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
  /** Freezes animation inside the board. */
  paused: boolean;
  /** Reported at most once per visual (forwarded from the sandbox). */
  onRuntimeError?: (message: string) => void;
  /** Fired when the sandbox reports it has drawn — the real board-readiness signal. */
  onVisualReady?: () => void;
  className?: string;
}

export interface TeacherPanelProps {
  mood: TeacherMood;
  /** What Aria is saying right now (live caption); null when silent. */
  speech: string | null;
  stepTitle: string | null;
  /** Shown instead of speech while the plan is loading. */
  isPlanning: boolean;
  className?: string;
}

export interface StepRailProps {
  steps: ReadonlyArray<Pick<LessonStep, "index" | "title">>;
  visuals: Readonly<Record<number, VisualSlot>>;
  currentStep: number;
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
