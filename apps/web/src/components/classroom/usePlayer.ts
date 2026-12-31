"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClassroomPhase, UseClassroom } from "@/lib/classroom/types";
import { useStt } from "@/lib/voice";
import { micMessageFor } from "./micMessage";
import { VISUAL_WAIT_MS } from "./playerTiming";
import type { TeacherMood } from "./types";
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
  /** What Aria is saying (or showing for reading) right now. */
  speech: string | null;
  mood: TeacherMood;
  togglePlay: () => void;
  toggleMute: () => void;
  raiseHand: () => void;
  explainDeeper: () => void;
  sendQuestion: (question: string) => void;
}

const DEEPER_PROMPT = "Please explain this step in more depth, with a simple example.";

/** True once the step's picture is ready (or failed), or we have waited long enough for it. */
function useVisualGate(phase: ClassroomPhase, step: number, isResolved: boolean): boolean {
  const [waitedStep, setWaitedStep] = useState<number | null>(null);

  useEffect(() => {
    if (phase !== "teaching" || isResolved) return;
    const timer = setTimeout(() => setWaitedStep(step), VISUAL_WAIT_MS);
    return () => clearTimeout(timer);
  }, [phase, step, isResolved]);

  return isResolved || waitedStep === step;
}

export function usePlayer(classroom: PlayerClassroom): PlayerApi {
  const { state, askQuestion, goToStep, next, pause, resume, finishAnswer } = classroom;
  const { phase, lesson, currentStep, visuals, answer } = state;

  const [isMuted, setIsMuted] = useState(false);
  const { speech, canSpeak, narrate, cancelSpeech } = useNarrator(isMuted);
  const { supported, listening, interim, error, start, stop } = useStt();

  const slotState = visuals[currentStep]?.state;
  const canNarrate = useVisualGate(
    phase,
    currentStep,
    slotState === "ready" || slotState === "failed",
  );
  const stepNarration = lesson?.steps[currentStep]?.narration ?? null;
  const answerNarration = answer?.narration ?? null;

  useEffect(() => {
    if (phase !== "teaching" || stepNarration === null || !canNarrate) return;
    return narrate(stepNarration, next);
  }, [phase, currentStep, stepNarration, canNarrate, narrate, next]);

  useEffect(() => {
    if (phase !== "answering" || answerNarration === null) return;
    return narrate(answerNarration, finishAnswer);
  }, [phase, answerNarration, narrate, finishAnswer]);

  const togglePlay = useCallback(() => {
    if (phase === "teaching") pause();
    else if (phase === "paused") resume();
    else if (phase === "finished") goToStep(0);
  }, [phase, pause, resume, goToStep]);

  const toggleMute = useCallback(() => setIsMuted((muted) => !muted), []);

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
    void askQuestion(DEEPER_PROMPT, { deeper: true });
  }, [askQuestion]);

  const isThinking =
    phase === "planning" ||
    (phase === "answering" && answer === null) ||
    (phase === "teaching" && speech === null && !canNarrate);
  const mood: TeacherMood = listening
    ? "listening"
    : speech !== null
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
    micError: micMessageFor(error),
    speech,
    mood,
    togglePlay,
    toggleMute,
    raiseHand,
    explainDeeper,
    sendQuestion,
  };
}
