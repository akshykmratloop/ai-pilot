"use client";

import { tempo, type Level, type SpeedFactor } from "@aipilot/protocol";
import { useCallback, useEffect, useRef } from "react";
import { useLang } from "@/lib/i18n";
import { useTts } from "@/lib/voice";
import { stepScript, type ResolvedCue } from "@/lib/voice/narrationScript";
import { runSequence } from "@/lib/voice/sequencer";
import { pacedWpm } from "@/lib/voice/voiceCalibration";
import { estimateDurationMs } from "@/lib/voice/wordClock";
import { readingPlanMs } from "./playerTiming";
import { useCaptionTrack, type Caption } from "./useCaptionTrack";

export interface NarrateOptions {
  /** Continue from the sentence this step reached, instead of starting it again. */
  resume?: boolean;
  /** Hold before the first sentence — the think pause owed by a previous step's question. */
  leadInMs?: number;
  /**
   * A `[[cue:name@word]]` has reached its word.
   *
   * Nothing passes this yet: the board that acts on a cue arrives with the engine in task 1.8a, so
   * D6 is **not** claimed as satisfied here. What this commit delivers is the grammar, the
   * resolution and the firing point — asking the model for cues before anything acts on them would
   * be worse than not asking, which is why commit 7's prompt will name `[[pause:]]` and `[[em:]]`
   * only.
   */
  onCue?: (cue: ResolvedCue) => void;
}

export interface Narrator {
  /**
   * The step's sentences and the one being said, which is what the caption renders.
   *
   * These are the SPOKEN strings, not the narration as the model wrote it. A word boundary
   * indexes the string the synthesiser was given, and the spoken form changes word counts, so
   * mapping back to the written text would need an alignment map across a lossy transform. The two
   * only differ when the model failed to write spoken form — and English is identity, so the
   * difference is Hindi-only, where the spoken words are what a child should be reading anyway.
   */
  caption: Caption;
  /** Aria is speaking or reading right now. Drives her mood; `activeSentence` cannot, since 0 is falsy. */
  isSpeaking: boolean;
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

export function useNarrator(isMuted: boolean, level: Level, speed: SpeedFactor = 1.0): Narrator {
  const lang = useLang();
  const { supported, voiceMissing, speak, cancel } = useTts(lang);
  // Only the stable half goes into `narrate`'s closure: `caption` changes on every word, and
  // `usePlayer` restarts the narration whenever `narrate`'s identity changes.
  const { caption, controls } = useCaptionTrack();
  const progress = useRef<Progress>({ text: "", index: 0 });

  /**
   * The speed is READ, not watched (requirement D4, and amendment D3/D4's "from the next sentence").
   *
   * Web Speech cannot change an utterance's rate once it has started, so a new factor can only be
   * heard on the next one. Watching it here would instead make `narrate` a new function, which
   * restarts the narration — repeating a sentence the student is in the middle of. Reading it at
   * the moment each sentence and each gap begins gives the amendment exactly: the current sentence
   * finishes as it was, everything after it is at the new speed.
   */
  const current = useRef(speed);
  useEffect(() => {
    current.current = speed;
  }, [speed]);

  const narrate = useCallback(
    (text: string, onDone: () => void, options?: NarrateOptions): (() => void) => {
      // Markers out, then the spoken form, then the split — so the sentences ARE the strings the
      // synthesiser is given (markup can no longer hide a boundary, and no marker can be read
      // aloud), and the caption is built from the same array. `prepared` below is what stops the
      // provider transforming them a second time.
      const script = stepScript(text, lang);
      const parts = script.sentences;
      const readFor = readingPlanMs(parts, level, lang);
      const silent = isMuted || !supported || voiceMissing;
      const paceNow = () => tempo(level, lang, current.current);

      if (progress.current.text !== text) progress.current = { text, index: 0 };
      const startAt = options?.resume ? progress.current.index : 0;

      controls.begin(
        {
          sentences: parts,
          emphasis: script.emphasis,
          cues: script.cues,
          onCue: options?.onCue,
        },
        !silent,
      );

      /**
       * A question earns the think pause instead of the ordinary gap: long enough for a child to
       * actually answer, per level. A `[[pause:]]` marker can only raise it, and scales with the
       * speed like every other pause.
       */
      const pauseAfter = (index: number): number => {
        const pace = paceNow();
        const natural = script.asksQuestion[index] ? pace.thinkMs : pace.gapMs;
        const marked = (script.pauseFloorMs[index] ?? 0) / current.current;
        return Math.max(natural, Math.round(marked));
      };

      const read = (sentence: string, index: number, done: () => void): (() => void) => {
        const ms = readFor[index] ?? 0;
        controls.enter(index, sentence, ms);
        const timer = setTimeout(() => {
          // Rate 0: this sentence was shown, not spoken, so it teaches no voice its pace.
          controls.leave(0);
          done();
        }, ms);
        return () => clearTimeout(timer);
      };
      const talk = (
        sentence: string,
        index: number,
        done: () => void,
        failed: () => void,
      ): (() => void) => {
        // The rate is read HERE, when this sentence starts, which is what makes a speed change
        // audible from the next sentence without restarting the one being spoken.
        const { rate } = paceNow();
        // The clock needs a duration before the sentence ends, so it is estimated from this
        // voice's measured pace and re-snapped from the real one when `leave` is called.
        const words = sentence.trim() ? sentence.trim().split(/\s+/).length : 0;
        controls.enter(index, sentence, estimateDurationMs(words, pacedWpm(null), rate));
        const handle = speak(sentence, {
          lang,
          prepared: true,
          rate,
          onStart: ({ voiceURI }) => controls.setVoice(voiceURI),
          onBoundary: ({ charIndex, kind }) => {
            if (kind === "word") controls.word(charIndex);
          },
          onEnd: () => {
            controls.leave(rate);
            done();
          },
          onError: failed,
        });
        return () => handle.cancel();
      };

      let stop: (() => void) | undefined;
      const begin = () =>
        runSequence(
          parts,
          {
            pauseAfter,
            // Muted, unsupported or no voice for this language: every sentence takes the reading
            // path from the start, rather than the sequencer's degrade-on-error route.
            speak: silent ? (text, index, done) => read(text, index, done) : talk,
            read,
            onSentence: (index) => {
              progress.current = { text, index };
            },
            onDone: () => {
              progress.current = { text, index: 0 };
              controls.end();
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
        controls.end();
      };
    },
    [isMuted, supported, voiceMissing, lang, level, speak, cancel, controls],
  );

  return {
    caption,
    isSpeaking: caption.activeSentence >= 0,
    canSpeak: supported,
    voiceMissing,
    narrate,
    cancelSpeech: cancel,
  };
}
