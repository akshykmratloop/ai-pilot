"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { ResolvedCue } from "@/lib/voice/narrationScript";
import {
  noteSentencePace,
  noteWordBoundary,
  speakingTier,
  type CaptionTier,
} from "@/lib/voice/voiceCalibration";
import { wordAtChar, wordAtElapsed, wordStarts } from "@/lib/voice/wordClock";

/** What the caption shows: the step's sentences, and where in them Aria has got to. */
export interface Caption {
  readonly sentences: readonly string[];
  /** -1 when nothing is being said. */
  readonly activeSentence: number;
  /** null at tier C, where there is no word timing to have. */
  readonly activeWord: number | null;
  /** Word indexes to emphasise in the ACTIVE sentence, from its `[[em:]]` markers. */
  readonly emphasis: readonly number[];
  readonly tier: CaptionTier;
}

export const EMPTY_CAPTION: Caption = {
  sentences: [],
  activeSentence: -1,
  activeWord: null,
  emphasis: [],
  tier: "C",
};

const NO_WORDS: readonly number[] = [];

/** A step as the caption needs it: what to show, what to stress, and what to tell the board. */
export interface CaptionScript {
  readonly sentences: readonly string[];
  /** Parallel to `sentences`; the word indexes each one emphasises. */
  readonly emphasis?: ReadonlyArray<readonly number[]>;
  readonly cues?: readonly ResolvedCue[];
  /** Called once per cue, when its word is reached. There is no board consumer until task 1.8a. */
  readonly onCue?: (cue: ResolvedCue) => void;
}

/** How often the tier-B clock moves the highlight. Fine enough to look live, coarse enough to be free. */
export const CLOCK_TICK_MS = 100;

/**
 * The transitions, kept apart from the caption they produce — and that separation is load-bearing.
 *
 * `useNarrator` closes over these in a `useCallback`, and `usePlayer` re-runs its narration effect
 * whenever that callback's identity changes. If the controls travelled in the same object as
 * `caption`, every caption update would hand the effect a new `narrate`, which would cancel the
 * narration and start it again, which would update the caption: a loop with no exit.
 */
export interface CaptionControls {
  /** A new step, and whether it is going to be spoken or only shown. */
  begin(script: CaptionScript, spoken: boolean): void;
  /** Which voice is speaking, from the provider's `onStart`. */
  setVoice(voiceURI: string | null): void;
  /** Sentence `index` has begun. `expectedMs` drives the clock; 0 means do not run one. */
  enter(index: number, sentence: string, expectedMs: number): void;
  /** The synthesiser reported a word at this character of the current sentence. */
  word(charIndex: number): void;
  /**
   * The current sentence ended; its real duration re-snaps this voice's pace.
   *
   * `rate` is the utterance's rate, and **0 means the sentence was shown rather than spoken** — a
   * reading timer's duration is the pacing table's, not any voice's, and letting it in would teach
   * the clock a pace the voice never had. `blendWpm` is where that is enforced.
   */
  leave(rate: number): void;
  /** Nothing is being said any more. */
  end(): void;
}

export interface CaptionTrack {
  readonly caption: Caption;
  /** Stable for the life of the component. See `CaptionControls`. */
  readonly controls: CaptionControls;
}

interface Live {
  index: number;
  starts: number[];
  chars: number;
  startedAt: number;
}

/**
 * Move the word, and return the SAME caption when it has not moved.
 *
 * Identity is what makes React render, and the clock ticks ten times a second against an estimate
 * the word only crosses a few times. A fresh object per tick would re-render the whole classroom
 * for a caption that reads identically — and, worse, would defeat the bail-out that keeps a parent
 * re-rendering in a loop from turning into an endless one.
 */
function withWord(current: Caption, activeWord: number | null, tier?: CaptionTier): Caption {
  const next = tier ?? current.tier;
  if (current.activeWord === activeWord && current.tier === next) return current;
  return { ...current, activeWord, tier: next };
}

/**
 * The caption's state machine, kept out of `useNarrator` so its transitions can be driven directly.
 *
 * Tier A and tier B both produce a word index; the difference is only where it comes from. So the
 * clock always runs and a `boundary` event simply overrides it and promotes the voice — which is
 * what makes "every voice starts at B" cost nothing: the first sentence is never dead while we
 * find out whether this voice reports positions at all.
 */
export function useCaptionTrack(): CaptionTrack {
  const [caption, setCaption] = useState<Caption>(EMPTY_CAPTION);
  const voice = useRef<string | null>(null);
  const live = useRef<Live | null>(null);
  const clock = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  /** Tier C's condition, as a ref, because the clock is started before a render can read the tier. */
  const spoken = useRef(false);
  const script = useRef<CaptionScript>({ sentences: [] });
  /** Cues already delivered, so a boundary and a clock tick cannot fire the same one twice. */
  const fired = useRef(new Set<string>());

  const stopClock = useCallback(() => {
    if (clock.current !== undefined) clearInterval(clock.current);
    clock.current = undefined;
  }, []);

  /**
   * Deliver every cue of this sentence the voice has now reached.
   *
   * Called from both word paths, because which path is live is a property of the voice: tier A
   * fires on the boundary event, tier B on the clock. Firing is a side effect, so it cannot live
   * inside the state updater, and a `Set` rather than a high-water mark because a cue must survive
   * a word index that moves backwards when a boundary corrects the clock.
   */
  const fireCues = useCallback((index: number, word: number) => {
    const { cues, onCue } = script.current;
    if (cues === undefined || onCue === undefined) return;
    for (const cue of cues) {
      const key = `${cue.name}@${cue.sentence}.${cue.word}`;
      if (cue.sentence !== index || cue.word > word || fired.current.has(key)) continue;
      fired.current.add(key);
      onCue(cue);
    }
  }, []);

  const begin = useCallback((next: CaptionScript, isSpoken: boolean) => {
    spoken.current = isSpoken;
    script.current = next;
    fired.current.clear();
    setCaption({
      sentences: [...next.sentences],
      activeSentence: -1,
      activeWord: null,
      emphasis: NO_WORDS,
      tier: isSpoken ? speakingTier(voice.current) : "C",
    });
  }, []);

  const setVoice = useCallback((voiceURI: string | null) => {
    voice.current = voiceURI;
    setCaption((current) =>
      current.tier === "C" ? current : { ...current, tier: speakingTier(voiceURI) },
    );
  }, []);

  const enter = useCallback(
    (index: number, sentence: string, expectedMs: number) => {
      const starts = wordStarts(sentence);
      live.current = { index, starts, chars: sentence.length, startedAt: Date.now() };
      setCaption((current) => ({
        ...current,
        activeSentence: index,
        activeWord: current.tier === "C" ? null : 0,
        emphasis: script.current.emphasis?.[index] ?? NO_WORDS,
      }));
      stopClock();
      // No clock at tier C: nothing is being said, so a moving word would claim a position that
      // has no referent. The sentence is still shown — only the word inside it is unknown.
      if (expectedMs <= 0 || !spoken.current) return;
      clock.current = setInterval(() => {
        const at = live.current;
        // A tier-A voice reports its own position, so the clock must neither move the word nor
        // fire a cue: an estimate is a guessed position, and D3 forbids firing at one.
        if (!at || speakingTier(voice.current) === "A") return;
        const word = wordAtElapsed(at.starts, at.chars, Date.now() - at.startedAt, expectedMs);
        setCaption((current) => withWord(current, word));
        fireCues(at.index, word);
      }, CLOCK_TICK_MS);
    },
    [fireCues, stopClock],
  );

  const word = useCallback(
    (charIndex: number) => {
      noteWordBoundary(voice.current);
      const at = live.current;
      if (!at) return;
      const word = wordAtChar(at.starts, charIndex);
      setCaption((current) => withWord(current, word, "A"));
      fireCues(at.index, word);
    },
    [fireCues],
  );

  const leave = useCallback(
    (rate: number) => {
      const at = live.current;
      stopClock();
      if (at) noteSentencePace(voice.current, at.starts.length, Date.now() - at.startedAt, rate);
      live.current = null;
    },
    [stopClock],
  );

  const end = useCallback(() => {
    stopClock();
    live.current = null;
    setCaption((current) =>
      current.activeSentence < 0 && current.activeWord === null
        ? current
        : { ...current, activeSentence: -1, activeWord: null },
    );
  }, [stopClock]);

  const controls = useMemo(
    () => ({ begin, setVoice, enter, word, leave, end }),
    [begin, setVoice, enter, word, leave, end],
  );

  return { caption, controls };
}
