"use client";

import { ANSWER_VISUAL_INDEX, faster, slower, tempo, type SpeedFactor } from "@aipilot/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UseClassroom } from "@/lib/classroom/types";
import { useLang, useStrings } from "@/lib/i18n";
import { mark, stepScope } from "@/lib/perf/marks";
import { useStt } from "@/lib/voice";
import { micMessageFor } from "./micMessage";
import type { TeacherMood } from "./types";
import type { Caption } from "./useCaptionTrack";
import { useNarrator } from "./useNarrator";

export type PlayerClassroom = ReturnType<UseClassroom>;

export interface PlayerApi {
  isPlaying: boolean;
  isMuted: boolean;
  canSpeak: boolean;
  canListen: boolean;
  isListening: boolean;
  interim: string;
  micError: string | null;
  /** No voice exists for this lesson's language; the narration is shown, not spoken. */
  voiceMissing: boolean;
  /** The step's sentences and where Aria has got to, for the caption. */
  caption: Caption;
  /** Aria is saying something right now. Drives her mood; activeSentence 0 is falsy and cannot. */
  isSpeaking: boolean;
  /** How fast Aria is speaking, as a multiple of the level's own pace. */
  speed: SpeedFactor;
  mood: TeacherMood;
  togglePlay: () => void;
  toggleMute: () => void;
  /** One rung slower, down to the floor. Heard from the next sentence; pauses lengthen at once. */
  speakSlower: () => void;
  /** One rung faster, up to the ceiling. */
  speakFaster: () => void;
  raiseHand: () => void;
  explainDeeper: () => void;
  sendQuestion: (question: string) => void;
}

/** A step that ends by asking the student something earns the think pause before the next one. */
function endsWithQuestion(narration: string): boolean {
  return /[?？]\s*$/.test(narration);
}

export function usePlayer(classroom: PlayerClassroom): PlayerApi {
  const { state, askQuestion, goToStep, next, pause, resume, finishAnswer } = classroom;
  const { phase, lesson, currentStep, answer, level } = state;
  const copy = useStrings();
  const lang = useLang();

  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<SpeedFactor>(1.0);
  const { caption, isSpeaking, canSpeak, voiceMissing, narrate, cancelSpeech } = useNarrator(
    isMuted,
    level,
    speed,
  );
  const { supported, listening, interim, error, start, stop } = useStt(lang);

  /**
   * What the last run of the narration effect was for, so a re-entry can be told from a new step.
   *
   * The effect re-runs on a pause/resume and on a mute toggle with the same step and the same
   * words, and replaying sentences the student has already heard is a real annoyance now that
   * there is a sentence index to keep. Identity alone is NOT the rule: `goToStep` back onto a step
   * already heard has identical text and must restart, which is why `togglePlay` clears this.
   */
  const lastRun = useRef<{ step: number; text: string } | null>(null);
  /** A think pause owed to the NEXT step, because this one ended on a question. */
  const leadIn = useRef<{ step: number; ms: number } | null>(null);

  const stepNarration = lesson?.steps[currentStep]?.narration ?? null;
  const answerNarration = answer?.narration ?? null;
  const stepCount = lesson?.steps.length ?? 0;

  /**
   * Read by the narration effects, never watched by them.
   *
   * Restarting narration is expensive — it cancels the utterance and says the sentence again — so
   * it must happen only when the WORDS change, never because a caller handed us a new object. A
   * parent that rebuilds its classroom on every render (the `next` callback and the `lesson` are
   * the two that used to be in the dependency list) would otherwise cancel and restart the
   * narration on every render, forever. Identity was never the signal; `stepNarration` is.
   */
  const latest = useRef({ next, finishAnswer, stepCount, speed });
  useEffect(() => {
    latest.current = { next, finishAnswer, stepCount, speed };
  });

  // Narration no longer waits for the picture. The board already shows the step's title in
  // chalk, the narration is self-contained prose, and the old gate cost up to 10 s of
  // silence per step for a picture that may never have been coming.
  useEffect(() => {
    if (phase !== "teaching" || stepNarration === null) return;
    mark("step-text-shown", stepScope(currentStep));

    const again = lastRun.current?.step === currentStep && lastRun.current?.text === stepNarration;
    lastRun.current = { step: currentStep, text: stepNarration };

    // Only a natural advance carries the pause forward, so `previous`, `goToStep` and an answer
    // returning to teaching never inherit one.
    const owed = leadIn.current?.step === currentStep ? leadIn.current.ms : 0;
    if (owed > 0) leadIn.current = null;

    const onStepDone = () => {
      // The FINAL step's closing question gets no pause and wants none: nothing follows it, so a
      // timer before the finished screen would be a silence with nothing on the other side.
      const isLast = currentStep === latest.current.stepCount - 1;
      leadIn.current =
        !isLast && endsWithQuestion(stepNarration)
          ? { step: currentStep + 1, ms: tempo(level, lang, latest.current.speed).thinkMs }
          : null;
      latest.current.next();
    };

    return narrate(stepNarration, onStepDone, { resume: again, leadInMs: owed });
  }, [phase, currentStep, stepNarration, narrate, level, lang]);

  useEffect(() => {
    if (phase !== "answering" || answerNarration === null) return;
    // Marked here too, or scope step:20 (an answer's visual) is a permanent half-pair:
    // `visual-ready` is recorded for it but nothing ever opens the pair.
    mark("step-text-shown", stepScope(ANSWER_VISUAL_INDEX));
    return narrate(answerNarration, () => latest.current.finishAnswer());
  }, [phase, answerNarration, narrate]);

  const togglePlay = useCallback(() => {
    if (phase === "teaching") pause();
    else if (phase === "paused") resume();
    else if (phase === "finished") {
      // Replaying the class starts step 0 from its first sentence, not from wherever it was left.
      lastRun.current = null;
      leadIn.current = null;
      goToStep(0);
    }
  }, [phase, pause, resume, goToStep]);

  const toggleMute = useCallback(() => setIsMuted((muted) => !muted), []);

  // One rung per press, and the rung stops at the table's own ends: `slower`/`faster` clamp rather
  // than wrap, so a child holding the button never arrives back at the speed they were escaping.
  const speakSlower = useCallback(() => setSpeed(slower), []);
  const speakFaster = useCallback(() => setSpeed(faster), []);

  const raiseHand = useCallback(() => {
    if (listening) return stop();
    if (!supported) return;
    cancelSpeech();
    pause();
    start((text) => void askQuestion(text));
  }, [listening, supported, stop, start, cancelSpeech, pause, askQuestion]);

  const sendQuestion = useCallback(
    (question: string) => {
      if (listening) stop();
      void askQuestion(question);
    },
    [listening, stop, askQuestion],
  );

  const explainDeeper = useCallback(() => {
    void askQuestion(copy.classroom.deeperPrompt, { deeper: true });
  }, [askQuestion, copy.classroom.deeperPrompt]);

  const isThinking = phase === "planning" || (phase === "answering" && answer === null);
  const mood: TeacherMood = listening
    ? "listening"
    : isSpeaking
      ? "speaking"
      : isThinking
        ? "thinking"
        : "idle";

  return {
    isPlaying: phase === "teaching",
    isMuted,
    canSpeak,
    canListen: supported,
    isListening: listening,
    interim,
    micError: micMessageFor(error, copy.voice),
    voiceMissing,
    caption,
    isSpeaking,
    speed,
    mood,
    togglePlay,
    toggleMute,
    speakSlower,
    speakFaster,
    raiseHand,
    explainDeeper,
    sendQuestion,
  };
}
