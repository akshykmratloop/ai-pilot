/**
 * Which word of a sentence is being said right now (requirement D5, caption tier B).
 *
 * Pure arithmetic, no timers and no React, so the awkward cases — a one-word sentence, elapsed
 * time past the estimate, a duration of zero — are asserted directly rather than through a
 * rendered component with a fake clock around it.
 *
 * Tier A reads the position straight from the synthesiser's `boundary` events. Tier B exists
 * because most voices do not emit them: it spreads the words across the sentence's expected
 * duration and is re-snapped at every sentence end, so drift can never exceed one sentence.
 */

/** Character index where each word starts. The caption highlights by word, the engine counts chars. */
export function wordStarts(sentence: string): number[] {
  const starts: number[] = [];
  let inWord = false;
  for (let i = 0; i < sentence.length; i += 1) {
    const isSpace = /\s/.test(sentence[i] ?? "");
    if (!isSpace && !inWord) starts.push(i);
    inWord = !isSpace;
  }
  return starts;
}

/** The word a character index falls inside — how a Tier-A boundary becomes a word number. */
export function wordAtChar(starts: readonly number[], charIndex: number): number {
  let index = 0;
  for (let i = 0; i < starts.length; i += 1) {
    if ((starts[i] ?? 0) <= charIndex) index = i;
    else break;
  }
  return index;
}

/**
 * The word to highlight after `elapsedMs` of an utterance expected to run `durationMs`.
 *
 * Proportional to CHARACTERS rather than to word count, because "photosynthesis" does not take the
 * same time as "is" and a word-count clock visibly races ahead on a long term.
 */
export function wordAtElapsed(
  starts: readonly number[],
  totalChars: number,
  elapsedMs: number,
  durationMs: number,
): number {
  if (starts.length === 0) return 0;
  if (durationMs <= 0) return starts.length - 1;
  const fraction = Math.min(1, Math.max(0, elapsedMs / durationMs));
  return wordAtChar(starts, fraction * totalChars);
}

/** How long a sentence of `words` should take at this measured pace and this utterance rate. */
export function estimateDurationMs(words: number, wpm: number, rate: number): number {
  if (words <= 0 || wpm <= 0 || rate <= 0) return 0;
  return (words / (wpm * rate)) * 60_000;
}

/**
 * Exponential moving average of a voice's real pace, in words per minute at rate 1.
 *
 * Weighted towards history so one clipped or interrupted sentence cannot throw the clock: a
 * cancelled utterance reports a short duration and would otherwise teach the clock to race.
 */
export const WPM_SMOOTHING = 0.3;

export function blendWpm(current: number | undefined, words: number, ms: number, rate: number) {
  if (words <= 0 || ms <= 0 || rate <= 0) return current;
  const observed = words / (ms / 60_000) / rate;
  if (current === undefined) return observed;
  return current * (1 - WPM_SMOOTHING) + observed * WPM_SMOOTHING;
}
