/**
 * Cue tokens: `@s<N>` anchors to a narration sentence, `@<sec>` to a wall-clock second (§3.1).
 *
 * A cue appears in two positions, and grammar decision G15 is what makes them one concept rather
 * than two: on its own line it opens a SCOPE that the following lines inherit, and trailing a verb
 * line it applies to that line only, overriding the scope. Same syntax, same bounds, one parser.
 */

import { CAPS, type Cue } from "./sceneGraph";

/**
 * `@s` then 1-2 digits. Deliberately not `\d+`: `@s100` is out of range by G11, and matching it
 * here only to reject it downstream loses the distinction between "not a cue" and "a cue naming a
 * sentence that cannot exist".
 */
const SENTENCE_CUE = /^@s(\d{1,3})$/;

/** `@` then seconds, at most one decimal place. `@2.5` is legal; `@2.55` is over-specified. */
const SECOND_CUE = /^@(\d{1,3}(?:\.\d)?)$/;

/** Cheap enough to run on every token before the two regexes. */
export function isCueToken(token: string): boolean {
  return token.startsWith("@") && token.length > 1;
}

/**
 * Parses a cue token, or returns `null` when it is out of the bounds G11 sets.
 *
 * `null` means malformed, not absent — callers check `isCueToken` first. The bounds exist because a
 * cue outside them can never fire: a sentence index past the verb cap has no verb to trigger, and
 * R11 caps a loop at 12 s so a cue a minute in would sit behind the end of the animation.
 */
export function parseCue(token: string): Cue | null {
  const sentence = SENTENCE_CUE.exec(token);
  if (sentence !== null) {
    const index = Number(sentence[1]);
    return index <= CAPS.maxSentenceCue ? { at: "sentence", index } : null;
  }

  const second = SECOND_CUE.exec(token);
  if (second !== null) {
    const seconds = Number(second[1]);
    return seconds <= CAPS.maxSecondCue ? { at: "second", seconds } : null;
  }

  return null;
}

/**
 * Tracks the cue scope while a document is read.
 *
 * Held as a value rather than mutated in the parser so the streaming path can carry it across
 * chunks: a scope opened in one chunk still governs lines that arrive in the next.
 */
export interface CueScope {
  readonly current: Cue | null;
}

export const NO_CUE: CueScope = { current: null };

export function openScope(cue: Cue): CueScope {
  return { current: cue };
}

/**
 * The cue a line actually fires on: its own inline cue if it has one, else the open scope (G15).
 */
export function cueFor(scope: CueScope, inline: Cue | null): Cue | null {
  return inline ?? scope.current;
}
