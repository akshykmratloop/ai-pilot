/** How long to wait for a step's picture before teaching without it. */
export const VISUAL_WAIT_MS = 10_000;
export const MIN_READ_MS = 3_000;
export const READ_MS_PER_WORD = 350;

/** Reading time for narration that is shown but not spoken (muted, or no speech support). */
export function readingTimeMs(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.max(MIN_READ_MS, words * READ_MS_PER_WORD);
}
