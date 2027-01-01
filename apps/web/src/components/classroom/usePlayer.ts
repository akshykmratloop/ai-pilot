"use client";

import { ANSWER_VISUAL_INDEX } from "@aipilot/protocol";
import { useCallback, useEffect, useState } from "react";
import type { UseClassroom } from "@/lib/classroom/types";
import { useLang, useStrings } from "@/lib/i18n";
import { mark, stepScope } from "@/lib/perf/marks";
import { useStt } from "@/lib/voice";
import { micMessageFor } from "./micMessage";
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
  /** No voice exists for this lesson's language; the narration is shown, not spoken. */
  voiceMissing: boolean;
  /** What Aria is saying (or showing for reading) right now. */
  speech: string | null;
  mood: TeacherMood;
  togglePlay: () => void;
  toggleMute: () => void;
  raiseHand: () => void;
  explainDeeper: () => void;
  sendQuestion: (question: string) => void;
}

export function usePlayer(classroom: PlayerClassroom): PlayerApi {
  const { state, askQuestion, goToStep, next, pause, resume, finishAnswer } = classroom;
  const { phase, lesson, currentStep, answer } = state;
  const copy = useStrings();

  const [isMuted, setIsMuted] = useState(false);
  const { speech, canSpeak, voiceMissing, narrate, cancelSpeech } = useNarrator(isMuted);
  const { supported, listening, interim, error, start, stop } = useStt(useLang());

  const stepNarration = lesson?.steps[currentStep]?.narration ?? null;
  const answerNarration = answer?.narration ?? null;

  // Narration no longer waits for the picture. The board already shows the step's title in
  // chalk, the narration is self-contained prose, and the old gate cost up to 10 s of
  // silence per step for a picture that may never have been coming.
  useEffect(() => {
    if (phase !== "teaching" || stepNarration === null) return;
    mark("step-text-shown", stepScope(currentStep));
    return narrate(stepNarration, next);
  }, [phase, currentStep, stepNarration, narrate, next]);

  useEffect(() => {
    if (phase !== "answering" || answerNarration === null) return;
    // Marked here too, or scope step:20 (an answer's visual) is a permanent half-pair:
    // `visual-ready` is recorded for it but nothing ever opens the pair.
    mark("step-text-shown", stepScope(ANSWER_VISUAL_INDEX));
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
    void askQuestion(copy.classroom.deeperPrompt, { deeper: true });
  }, [askQuestion, copy.classroom.deeperPrompt]);

  const isThinking = phase === "planning" || (phase === "answering" && answer === null);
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
    micError: micMessageFor(error, copy.voice),
    voiceMissing,
    speech,
    mood,
    togglePlay,
    toggleMute,
    raiseHand,
    explainDeeper,
    sendQuestion,
  };
}
