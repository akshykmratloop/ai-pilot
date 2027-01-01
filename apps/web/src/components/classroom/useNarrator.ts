"use client";

import { useCallback, useState } from "react";
import { useLang } from "@/lib/i18n";
import { useTts } from "@/lib/voice";
import { readingTimeMs } from "./playerTiming";

export interface Narrator {
  /** Text currently being said (or shown for reading); null when silent. */
  speech: string | null;
  canSpeak: boolean;
  /** The browser has no voice for this lesson's language, so it is read on screen only. */
  voiceMissing: boolean;
  /** Speaks (or shows) `text`, then calls `onDone` once. Returns a canceller that never calls `onDone`. */
  narrate: (text: string, onDone: () => void) => () => void;
  cancelSpeech: () => void;
}

export function useNarrator(isMuted: boolean): Narrator {
  const lang = useLang();
  const { supported, voiceMissing, speak, cancel } = useTts(lang);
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
      // `voiceMissing` belongs in this condition, not only in the banner. With no voice for the
      // language the browser either says nothing or reads Devanagari through an English voice,
      // which is sounds rather than words; either way `onEnd` is not a reliable signal and the
      // lesson would stall. Reading on screen is the honest degrade the banner announces.
      if (isMuted || !supported || voiceMissing) {
        readInstead();
      } else {
        speak(text, { lang, onEnd: finish, onError: readInstead });
      }

      return () => {
        isActive = false;
        clearTimeout(timer);
        cancel();
        setSpeech(null);
      };
    },
    [isMuted, supported, voiceMissing, lang, speak, cancel],
  );

  return { speech, canSpeak: supported, voiceMissing, narrate, cancelSpeech: cancel };
}
