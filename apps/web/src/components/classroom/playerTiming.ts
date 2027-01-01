import { PACING, type LangCode, type Level } from "@aipilot/protocol";

export const MIN_READ_MS = 3_000;

function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/**
 * Reading time for narration that is shown but not spoken (muted, or no voice for the language).
 *
 * Per word from the pacing table, so a six-year-old gets 700 ms a word where a seventeen-year-old
 * gets 330. It was a flat 350 for everyone.
 */
export function readingTimeMs(text: string, level: Level, lang: LangCode): number {
  return wordCount(text) * PACING[level][lang].fallbackMsPerWord;
}

/**
 * How long to show each sentence of a step, with `MIN_READ_MS` as a floor on the STEP.
 *
 * The floor belongs to the step rather than to each sentence: applied per sentence, a short
 * sentence at `senior` would sit on screen for three seconds on its own and reading mode would
 * run far slower than speech. A very short step is still held long enough to read, which is what
 * the floor is actually for, by scaling its sentences up together.
 */
export function readingPlanMs(
  sentences: readonly string[],
  level: Level,
  lang: LangCode,
): number[] {
  const times = sentences.map((sentence) => readingTimeMs(sentence, level, lang));
  const total = times.reduce((sum, ms) => sum + ms, 0);
  if (total >= MIN_READ_MS || total === 0) return times;
  return times.map((ms) => Math.round((ms * MIN_READ_MS) / total));
}
