"use client";

import { useCallback, useState } from "react";
import { useTts } from "@/lib/voice";
import { readingTimeMs } from "./playerTiming";

export interface Narrator {
  /** Text currently being said (or shown for reading); null when silent. */
  speech: string | null;
  canSpeak: boolean;
  /** Speaks (or shows) `text`, then calls `onDone` once. Returns a canceller that never calls `onDone`. */
  narrate: (text: string, onDone: () => void) => () => void;
  cancelSpeech: () => void;
}

export function useNarrator(isMuted: boolean): Narrator {
  const { supported, speak, cancel } = useTts();
  const [speech, setSpeech] = useState<string | null>(null);

  const narrate = useCallback(
    (text: string, onDone: () => void): (() => void) => {
      let isActive = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        if (!isActive) return;
        isActive = false;
        setSpeech(null);
        onDone();
      };
      const readInstead = () => {
        timer = setTimeout(finish, readingTimeMs(text));
      };

      setSpeech(text);
      if (isMuted || !supported) {
        readInstead();
      } else {
        speak(text, { onEnd: finish, onError: readInstead });
      }

      return () => {
        isActive = false;
        clearTimeout(timer);
        cancel();
        setSpeech(null);
      };
    },
    [isMuted, supported, speak, cancel],
  );

  return { speech, canSpeak: supported, narrate, cancelSpeech: cancel };
}
