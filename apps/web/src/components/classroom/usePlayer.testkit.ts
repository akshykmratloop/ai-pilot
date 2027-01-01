import type { LessonPlan } from "@aipilot/protocol";
import { vi } from "vitest";
import { initialClassroomState } from "@/lib/classroom/reducer";
import type { ClassroomLesson, ClassroomState, VisualSlot } from "@/lib/classroom/types";
import type { UseSttResult, UseTtsResult } from "@/lib/voice";
import { VISUAL_IDS } from "@/test/board.testkit";
import { EMPTY_CAPTION } from "./useCaptionTrack";
import type { PlayerApi, PlayerClassroom } from "./usePlayer";

export const LESSON: LessonPlan = {
  lessonId: "550e8400-e29b-41d4-a716-446655440000",
  topic: "Photosynthesis",
  title: "How Plants Make Food",
  summary: "Plants turn light into food.",
  steps: [0, 1].map((index) => ({
    index,
    title: `Step ${index + 1}`,
    narration: `Narration for step ${index + 1} goes here.`,
    caption: `Caption ${index + 1}`,
    visualBrief: "A picture",
    visualKind: "svg" as const,
    style: "flat_vector" as const,
    labels: [],
  })),
};

/** The same lesson as the classroom state carries it: a title plus the steps it knows. */
export const TAUGHT: ClassroomLesson = { title: LESSON.title, steps: LESSON.steps };

/** Only the opener's step 0 is known; the planner is still writing the rest. */
export const PARTIAL: ClassroomLesson = { title: null, steps: [LESSON.steps[0]!] };

export const RESOLVED: VisualSlot = { state: "failed", visualId: VISUAL_IDS[0] };
export const PENDING: VisualSlot = { state: "pending", visualId: null };

export function makeClassroom(overrides: Partial<ClassroomState> = {}): PlayerClassroom {
  return {
    state: { ...initialClassroomState(), ...overrides },
    startLesson: vi.fn(),
    resumeLesson: vi.fn(),
    askQuestion: vi.fn(),
    goToStep: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    finishAnswer: vi.fn(),
    changeLanguage: vi.fn(),
    repairVisual: vi.fn(),
    restyleVisual: vi.fn(),
    restyling: null,
    restyleFailed: false,
    reset: vi.fn(),
  };
}

/** Same action fns (stable, like the real hook), new state. */
export function withState(
  classroom: PlayerClassroom,
  overrides: Partial<ClassroomState>,
): PlayerClassroom {
  return { ...classroom, state: { ...classroom.state, ...overrides } };
}

export function teachingState(visuals: Record<number, VisualSlot> = { 0: RESOLVED }) {
  return { phase: "teaching" as const, lesson: TAUGHT, planComplete: true, visuals };
}

/** Teaching step 0 of a lesson whose plan has not arrived yet. */
export function partialState(visuals: Record<number, VisualSlot> = { 0: PENDING }) {
  return { phase: "teaching" as const, lesson: PARTIAL, planComplete: false, visuals };
}

export function makeTts(overrides: Partial<UseTtsResult> = {}): UseTtsResult {
  return {
    supported: true,
    speaking: false,
    voiceMissing: false,
    speak: vi.fn(() => ({
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      finished: Promise.resolve(),
    })),
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    ...overrides,
  };
}

/**
 * What `usePlayer` returns, for the components that are given it rather than calling it.
 *
 * `StageFrame` and `ClassroomAside` take the player as data, so their tests set a field — a mic
 * error, "listening", "muted" — instead of mocking `useStt`/`useTts` and driving the hook to
 * produce it.
 */
export function makePlayer(overrides: Partial<PlayerApi> = {}): PlayerApi {
  return {
    isPlaying: false,
    isMuted: false,
    canSpeak: true,
    canListen: true,
    voiceMissing: false,
    isListening: false,
    interim: "",
    micError: null,
    caption: EMPTY_CAPTION,
    isSpeaking: false,
    speed: 1.0,
    mood: "idle",
    togglePlay: vi.fn(),
    toggleMute: vi.fn(),
    speakSlower: vi.fn(),
    speakFaster: vi.fn(),
    raiseHand: vi.fn(),
    explainDeeper: vi.fn(),
    sendQuestion: vi.fn(),
    ...overrides,
  };
}

/**
 * The sentence Aria is on, or null when she is on none.
 *
 * `usePlayer` used to return the whole spoken string as `speech`; it now returns a `Caption`, whose
 * sentences are the strings handed to the synthesiser one at a time. For a single-sentence step the
 * two are the same text, which is why the narration tests read it through here.
 */
export function spokenLine(player: PlayerApi): string | null {
  const { caption } = player;
  if (caption.activeSentence < 0) return null;
  return caption.sentences[caption.activeSentence] ?? null;
}

export function makeStt(overrides: Partial<UseSttResult> = {}): UseSttResult {
  return {
    supported: true,
    listening: false,
    interim: "",
    error: null,
    start: vi.fn(),
    stop: vi.fn(),
    ...overrides,
  };
}
