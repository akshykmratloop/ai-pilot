import { DEFAULT_NATIVE_WPM } from "@aipilot/protocol";
import { blendWpm } from "./wordClock";

/**
 * What each voice has been observed to do, so the caption can follow it (requirement D5).
 *
 * Keyed per `voiceURI` because both facts are properties of the VOICE, not of the browser: whether
 * it reports word boundaries at all, and how fast it really reads. The provider is the only party
 * that knows which voice it picked, which is why `onStart` carries the URI.
 *
 * - **A** — this voice has been seen to emit word boundaries, so the position is exact.
 * - **B** — it has not, so the word clock spreads the sentence over its expected duration and
 *   re-snaps at every sentence end.
 * - **C** — nothing is being spoken (muted, or no voice for the language), so there is no word
 *   timing to have. The sentence is still shown; only the word is unknown.
 *
 * Every voice starts at B rather than C, so the first sentence is never dead while we find out.
 *
 * In memory for Phase 1a. Persisting it per browser is task 2.10c's job, together with the
 * `cancel()`-latency measurements that belong beside it; writing to `sessionStorage` here would
 * store something nothing yet reads.
 */

export type CaptionTier = "A" | "B" | "C";

/** A voice the engine could not name. They all behave alike, so they share one entry. */
const UNNAMED = "(unnamed)";

const emitsWordBoundaries = new Set<string>();
const observedWpm = new Map<string, number>();

const key = (voiceURI: string | null): string => voiceURI ?? UNNAMED;

/** The tier to use while this voice is actually speaking. `C` is decided by the caller, not here. */
export function speakingTier(voiceURI: string | null): "A" | "B" {
  return emitsWordBoundaries.has(key(voiceURI)) ? "A" : "B";
}

/** One word boundary is enough: a voice that reports them reports them for everything it says. */
export function noteWordBoundary(voiceURI: string | null): void {
  emitsWordBoundaries.add(key(voiceURI));
}

/** Re-snap the clock: what this voice actually took for a sentence of this many words. */
export function noteSentencePace(
  voiceURI: string | null,
  words: number,
  ms: number,
  rate: number,
): void {
  const blended = blendWpm(observedWpm.get(key(voiceURI)), words, ms, rate);
  if (blended !== undefined) observedWpm.set(key(voiceURI), blended);
}

/**
 * This voice's measured pace, or the assumed one until it has said something.
 *
 * The seed matters: without it the first sentence of the first lesson has no clock at all, and a
 * caption that only starts working on sentence two is worse than one that starts approximately.
 */
export function pacedWpm(voiceURI: string | null): number {
  return observedWpm.get(key(voiceURI)) ?? DEFAULT_NATIVE_WPM;
}

/** Tests only: module state outlives a single `it`, which is the point of a cache. */
export function resetVoiceCalibration(): void {
  emitsWordBoundaries.clear();
  observedWpm.clear();
}
