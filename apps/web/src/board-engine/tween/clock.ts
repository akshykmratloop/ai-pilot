/**
 * When each verb is running, and how far through it is. Pure arithmetic over elapsed milliseconds.
 *
 * Every timing decision lives here and nothing else in the slice asks what time it is: `verbs.ts`
 * turns a progress value into element writes, and `driver.ts` is a thin `requestAnimationFrame`
 * loop. That split is what makes the timing testable at all — this repo's jsdom has no rAF, no
 * layout, no `getBBox` and no `getCTM`, so anything that reads the clock from the DOM cannot be
 * asserted in a unit test, and slice 2's font floor was redesigned for the same reason.
 *
 * **Cues are sentence-ONSET, and catch-up.** `cue{index: N}` from the host means "every sentence cue
 * with index ≤ N has now fired", not "cue N fires". Narration does not wait for the picture
 * (`usePlayer.ts:94-96`) and a scene arrives seconds after sentence 0 begins, so an edge-triggered
 * cue would leave `@s0`..`@s2` verbs on a late picture never running at all. Catch-up also makes a
 * resume re-entry harmless, since firing an index that already fired changes nothing.
 */

import type { Cue, SceneVerb } from "../sceneGraph";

/**
 * R11's loop cap, in seconds, which until slice 2b existed only in prose.
 *
 * `sceneGraph.ts` bounds a delay or duration at `BOUNDS.time` (60 s) and its comment cites a 12 s
 * loop cap that was never encoded anywhere. The cap belongs to the clock rather than to each verb:
 * one place decides how long a board may keep moving, so no verb can opt out of it.
 */
export const LOOP_CAP_SECONDS = 12;

/** The default a verb with no `~duration` runs for. */
export const DEFAULT_DURATION_SECONDS = 0.6;

const MS = 1000;

/**
 * When each sentence index began, in clock milliseconds.
 *
 * A map and not a count, because a verb cued at `@s2` must start when sentence 2 began rather than
 * when the clock did — two sentences into a step that is a several-second difference.
 */
export type CueTimes = ReadonlyMap<number, number>;

export interface ClockOptions {
  /** Durations collapse to 0 and nothing loops, but cue and delay SEQUENCING is preserved. */
  reducedMotion: boolean;
}

/**
 * The moment a cue opens, or null while it has not fired yet.
 *
 * A second cue needs no host message: it is a time, and the clock already knows the time.
 */
function cueStartMs(cue: Cue | null, cues: CueTimes): number | null {
  if (cue === null) return 0;
  if (cue.at === "second") return cue.seconds * MS;
  return cues.get(cue.index) ?? null;
}

/** A verb's own window: when it starts, and how long it runs. */
function windowOf(
  verb: SceneVerb,
  cues: CueTimes,
  options: ClockOptions,
): { startMs: number; durationMs: number } | null {
  const cueAt = cueStartMs(verb.cue, cues);
  if (cueAt === null) return null;
  const startMs = cueAt + (verb.delaySeconds ?? 0) * MS;
  // Reduced motion keeps the sequence and removes the movement. Jumping every verb to t=0 instead
  // would collapse `@s1 hi a` and `@s2 hi b` onto the same instant, which is a different picture,
  // and §8 asks for less motion rather than less teaching.
  const seconds = options.reducedMotion ? 0 : (verb.durationSeconds ?? DEFAULT_DURATION_SECONDS);
  return { startMs, durationMs: seconds * MS };
}

/**
 * How far through its motion a verb is at this instant: 0..1, or null when it is not running.
 *
 * A verb that has finished reports 1 rather than null, because its end state is where the picture
 * should stay — a `fade` that reported null once complete would have its node snap back to full
 * opacity on the next frame.
 */
export function progressOf(
  verb: SceneVerb,
  elapsedMs: number,
  cues: CueTimes,
  options: ClockOptions,
): number | null {
  const window = windowOf(verb, cues, options);
  if (window === null) return null;
  const since = elapsedMs - window.startMs;
  if (since < 0) return null;
  // A zero-length window is already over: reduced motion, or an explicit `~0`.
  if (window.durationMs <= 0) return 1;
  if (!verb.loop || options.reducedMotion) return Math.min(1, since / window.durationMs);
  // R11: looping stops at the cap, and rests at the end of a cycle rather than mid-swing.
  if (since >= LOOP_CAP_SECONDS * MS) return 1;
  return (since % window.durationMs) / window.durationMs;
}

/** True once no verb can change again, so the driver can stop burning frames. */
export function isSettled(
  verbs: readonly SceneVerb[],
  elapsedMs: number,
  cues: CueTimes,
  options: ClockOptions,
): boolean {
  return verbs.every((verb) => {
    const window = windowOf(verb, cues, options);
    if (window === null) return false;
    const ends = verb.loop && !options.reducedMotion ? LOOP_CAP_SECONDS * MS : window.durationMs;
    return elapsedMs >= window.startMs + ends;
  });
}

/**
 * Folds a host cue into the fired set, as catch-up.
 *
 * Returns the times map to use next. Every index from the last one fired up to `index` is stamped
 * with this instant, so a picture that arrives during sentence 2 runs its `@s0` and `@s1` verbs
 * immediately instead of waiting for a sentence that has already been spoken.
 */
export function fireCue(cues: CueTimes, index: number, elapsedMs: number): CueTimes {
  if (index < 0) return cues;
  const next = new Map(cues);
  for (let at = 0; at <= index; at += 1) {
    if (!next.has(at)) next.set(at, elapsedMs);
  }
  return next;
}
