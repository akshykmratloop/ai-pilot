/**
 * Speaks a step one sentence at a time, with a pause between sentences.
 *
 * Pure on purpose: no React, no hooks, no provider. Narration used to be a single utterance per
 * step and the hook's completion latch was built for exactly one end event — so turning it into a
 * sequence is the highest-risk change in task 1.10, and "fires `onDone` exactly once" is worth
 * proving as a function rather than through `renderHook`.
 *
 * Why the host owns the sequence rather than the provider: gap timing has to survive a provider
 * swap (task 2.8 adds Cartesia behind the same seam) and has to be drivable by fake timers. A
 * provider that queued its own gaps would have to reimplement them per vendor, and neither fake
 * could reproduce them.
 *
 * A gap exists only BETWEEN two sentences. After the last one there is no next sentence, so there
 * is no pause: `onDone` fires on its end event, synchronously, exactly as the single-utterance
 * version did. A trailing timer would break the existing assertion that the lesson advances the
 * moment speech ends.
 */

export interface SequenceHandlers {
  /**
   * How long to hold after sentence `index`, asked for at the moment the gap is scheduled.
   *
   * A function rather than a number on the sentence, because the student can change the speaking
   * speed mid-step and requirement D4 says every pause rescales at once. A pause baked in when the
   * step started would keep the old pacing for the rest of the step. The sequencer therefore knows
   * nothing about the pacing table — which is also what lets it survive the provider swap in 2.8.
   */
  pauseAfter(index: number): number;
  /**
   * Speak one sentence. `done` at its end; `failed` if synthesis errored. Returns a canceller.
   *
   * The index comes with the text because two sentences in a step can be identical, so the caller
   * cannot recover it by searching — and per-sentence reading times are looked up by position.
   */
  speak(text: string, index: number, done: () => void, failed: () => void): () => void;
  /** Show one sentence for its reading time, then `done`. The degrade path. Returns a canceller. */
  read(text: string, index: number, done: () => void): () => void;
  /** Which sentence is now current, before it starts. */
  onSentence?(index: number): void;
  /** The step is finished. Called exactly once, or never if cancelled. */
  onDone(): void;
}

/**
 * @param startAt resume point — the sentence to begin from, for a pause that is being resumed.
 * @returns a canceller that stops speech and any pending pause, and never calls `onDone`.
 */
export function runSequence(
  sentences: readonly string[],
  handlers: SequenceHandlers,
  startAt = 0,
): () => void {
  let cancelled = false;
  let stopCurrent: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // One synthesis error degrades the REST of the step to reading, rather than restarting it or
  // dropping the sentences after the one that failed.
  let degraded = false;

  const cancel = (): void => {
    if (cancelled) return;
    cancelled = true;
    stopCurrent?.();
    if (timer !== undefined) clearTimeout(timer);
  };

  const advance = (index: number): void => {
    if (cancelled) return;
    if (index >= sentences.length - 1) {
      handlers.onDone();
      return;
    }
    const pause = handlers.pauseAfter(index);
    if (pause <= 0) {
      play(index + 1);
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      play(index + 1);
    }, pause);
  };

  function play(index: number): void {
    if (cancelled) return;
    const sentence = sentences[index];
    if (sentence === undefined) {
      handlers.onDone();
      return;
    }
    handlers.onSentence?.(index);
    const done = () => advance(index);
    stopCurrent = degraded
      ? handlers.read(sentence, index, done)
      : handlers.speak(sentence, index, done, () => {
          degraded = true;
          stopCurrent = handlers.read(sentence, index, done);
        });
  }

  play(startAt);
  return cancel;
}
