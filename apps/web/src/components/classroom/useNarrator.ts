"use client";

import { tempo, type Level } from "@aipilot/protocol";
import { useCallback, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { useTts } from "@/lib/voice";
import { runSequence, type SequenceSentence } from "@/lib/voice/sequencer";
import { splitSentences } from "@/lib/voice/sentences";
import { speechText } from "@/lib/voice/spokenForm";
import { readingPlanMs } from "./playerTiming";

export interface NarrateOptions {
  /** Continue from the sentence this step reached, instead of starting it again. */
  resume?: boolean;
  /** Hold before the first sentence — the think pause owed by a previous step's question. */
  leadInMs?: number;
}

export interface Narrator {
  /** Text currently being said (or shown for reading); null when silent. */
  speech: string | null;
  canSpeak: boolean;
  /** The browser has no voice for this lesson's language, so it is read on screen only. */
  voiceMissing: boolean;
  /** Speaks (or shows) `text`, then calls `onDone` once. Returns a canceller that never calls `onDone`. */
  narrate: (text: string, onDone: () => void, options?: NarrateOptions) => () => void;
  cancelSpeech: () => void;
}

/** Where a step had got to, so a pause or a mute toggle does not replay what was already heard. */
interface Progress {
  text: string;
  index: number;
}

export function useNarrator(isMuted: boolean, level: Level): Narrator {
  const lang = useLang();
  const { supported, voiceMissing, speak, cancel } = useTts(lang);
  const [speech, setSpeech] = useState<string | null>(null);
  const progress = useRef<Progress>({ text: "", index: 0 });

  const narrate = useCallback(
    (text: string, onDone: () => void, options?: NarrateOptions): (() => void) => {
      // Transform first, then split, so the sentences ARE the strings the synthesiser is given:
      // markup can no longer hide a sentence boundary, and task 1.10's caption is built from the
      // same array. `prepared` below is what stops the provider transforming them a second time.
      const spokenWhole = speechText(text, lang);
      const parts = splitSentences(spokenWhole, lang);
      const pace = tempo(level, lang, 1.0);
      const readFor = readingPlanMs(parts, level, lang);
      const silent = isMuted || !supported || voiceMissing;

      const sentences: SequenceSentence[] = parts.map((sentence) => ({
        text: sentence,
        // A question gets the think pause instead of the ordinary gap: long enough for a child to
        // actually answer it, per level, rather than the same half second as any other sentence.
        pauseAfterMs: /[?？]\s*$/.test(sentence) ? pace.thinkMs : pace.gapMs,
      }));

      if (progress.current.text !== text) progress.current = { text, index: 0 };
      const startAt = options?.resume ? progress.current.index : 0;

      const read = (_sentence: string, index: number, done: () => void): (() => void) => {
        const timer = setTimeout(done, readFor[index] ?? 0);
        return () => clearTimeout(timer);
      };
      const talk = (
        sentence: string,
        _index: number,
        done: () => void,
        failed: () => void,
      ): (() => void) => {
        const handle = speak(sentence, {
          lang,
          prepared: true,
          rate: pace.rate,
          onEnd: done,
          onError: failed,
        });
        return () => handle.cancel();
      };

      let stop: (() => void) | undefined;
      const begin = () =>
        runSequence(
          sentences,
          {
            // Muted, unsupported or no voice for this language: every sentence takes the reading
            // path from the start, rather than the sequencer's degrade-on-error route.
            speak: silent ? (text, index, done) => read(text, index, done) : talk,
            read,
            onSentence: (index) => {
              progress.current = { text, index };
              setSpeech(parts[index] ?? null);
            },
            onDone: () => {
              progress.current = { text, index: 0 };
              setSpeech(null);
              onDone();
            },
          },
          startAt,
        );

      // `voiceMissing` belongs in this condition, not only in the banner. With no voice for the
      // language the browser either says nothing or reads Devanagari through an English voice,
      // which is sounds rather than words; either way `onEnd` is not a reliable signal and the
      // lesson would stall. Reading on screen is the honest degrade the banner announces.
      const leadIn = options?.leadInMs ?? 0;
      let leadInTimer: ReturnType<typeof setTimeout> | undefined;
      if (leadIn > 0) {
        leadInTimer = setTimeout(() => {
          leadInTimer = undefined;
          stop = begin();
        }, leadIn);
      } else {
        stop = begin();
      }

      return () => {
        if (leadInTimer !== undefined) clearTimeout(leadInTimer);
        stop?.();
        if (!silent) cancel();
        setSpeech(null);
      };
    },
    [isMuted, supported, voiceMissing, lang, level, speak, cancel],
  );

  return { speech, canSpeak: supported, voiceMissing, narrate, cancelSpeech: cancel };
}
