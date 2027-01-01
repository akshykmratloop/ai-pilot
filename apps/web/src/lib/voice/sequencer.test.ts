// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runSequence, type SequenceHandlers } from "./sequencer";

/**
 * The six completion paths, as a pure function rather than through `renderHook`.
 *
 * The hook this replaces had a latch built for exactly ONE end event. A sequence that fired
 * `onDone` twice would advance the lesson two steps at once, and one that never fired it would
 * stall on a step forever — so each path gets its own assertion, and every one of them checks the
 * count rather than merely that it happened.
 */

interface Recorder {
  readonly handlers: SequenceHandlers;
  readonly spoken: string[];
  readonly shown: string[];
  readonly started: number[];
  /** The index each handler was given, which is how a duplicate sentence is still timed right. */
  readonly spokenAt: number[];
  readonly shownAt: number[];
  done: number;
  /** End the sentence currently being spoken. */
  end(): void;
  /** Fail the sentence currently being spoken. */
  fail(): void;
  /** Finish the sentence currently being read on screen. */
  finishRead(): void;
  readonly cancels: number[];
  /** The gap the handler will report next — changeable mid-sequence, as a speed change is. */
  pause: number;
}

function recorder(pause = 500): Recorder {
  let endCurrent: (() => void) | undefined;
  let failCurrent: (() => void) | undefined;
  let endRead: (() => void) | undefined;
  const r: Recorder = {
    spoken: [],
    shown: [],
    started: [],
    spokenAt: [],
    shownAt: [],
    cancels: [],
    done: 0,
    pause,
    end: () => endCurrent?.(),
    fail: () => failCurrent?.(),
    finishRead: () => endRead?.(),
    handlers: {
      pauseAfter: () => r.pause,
      speak(text, index, done, failed) {
        r.spoken.push(text);
        r.spokenAt.push(index);
        endCurrent = done;
        failCurrent = failed;
        return () => r.cancels.push(index);
      },
      read(text, index, done) {
        r.shown.push(text);
        r.shownAt.push(index);
        endRead = done;
        return () => r.cancels.push(-1);
      },
      onSentence: (index) => r.started.push(index),
      onDone: () => {
        r.done += 1;
      },
    },
  };
  return r;
}

const THREE = ["One.", "Two.", "Three."];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("runSequence", () => {
  it("speaks each sentence in turn, waiting the gap between them", () => {
    const r = recorder();
    runSequence(THREE, r.handlers);

    expect(r.spoken).toEqual(["One."]);
    r.end();
    expect(r.spoken).toEqual(["One."]); // still in the gap
    vi.advanceTimersByTime(500);
    expect(r.spoken).toEqual(["One.", "Two."]);
    r.end();
    vi.advanceTimersByTime(500);
    expect(r.spoken).toEqual(["One.", "Two.", "Three."]);
    expect(r.started).toEqual([0, 1, 2]);
  });

  /**
   * A gap belongs between two sentences, so the last one has nothing after it. `onDone` has to
   * land on its end event with no timer in front, or the existing assertion that the lesson
   * advances the moment speech ends fails.
   */
  it("finishes on the last end event with no trailing pause", () => {
    const r = recorder();
    runSequence(THREE, r.handlers);
    r.end();
    vi.advanceTimersByTime(500);
    r.end();
    vi.advanceTimersByTime(500);

    expect(r.done).toBe(0);
    r.end();
    expect(r.done).toBe(1);
    vi.advanceTimersByTime(10_000);
    expect(r.done).toBe(1);
  });

  it("behaves exactly as a single utterance for a one-sentence step", () => {
    const r = recorder();
    runSequence(["Only one."], r.handlers);

    expect(r.spoken).toEqual(["Only one."]);
    r.end();
    expect(r.done).toBe(1);
  });

  it("skips the wait when the gap is zero", () => {
    const r = recorder(0);
    runSequence(THREE, r.handlers);
    r.end();
    expect(r.spoken).toEqual(["One.", "Two."]);
  });

  /**
   * The gap is asked for when it is scheduled, not when the step starts — which is how a speed
   * change reaches pauses the step had already planned (requirement D4).
   */
  it("asks for each gap at the moment it schedules it", () => {
    const r = recorder();
    r.pause = 500;
    runSequence(THREE, r.handlers);

    r.end();
    r.pause = 900;
    vi.advanceTimersByTime(500);
    expect(r.spoken).toEqual(["One.", "Two."]);

    r.end();
    vi.advanceTimersByTime(500);
    expect(r.spoken).toEqual(["One.", "Two."]);
    vi.advanceTimersByTime(400);
    expect(r.spoken).toEqual(["One.", "Two.", "Three."]);
  });

  describe("cancelling", () => {
    it("stops mid-sentence and never finishes", () => {
      const r = recorder();
      const cancel = runSequence(THREE, r.handlers);
      cancel();

      expect(r.cancels).toHaveLength(1);
      r.end();
      vi.advanceTimersByTime(10_000);
      expect(r.done).toBe(0);
      expect(r.spoken).toEqual(["One."]);
    });

    it("stops inside a gap, so the next sentence never starts", () => {
      const r = recorder();
      const cancel = runSequence(THREE, r.handlers);
      r.end();
      cancel();
      vi.advanceTimersByTime(10_000);

      expect(r.spoken).toEqual(["One."]);
      expect(r.done).toBe(0);
    });

    it("is safe to call twice", () => {
      const r = recorder();
      const cancel = runSequence(THREE, r.handlers);
      cancel();
      cancel();
      expect(r.cancels).toHaveLength(1);
    });

    it("ignores an end event that arrives after cancellation", () => {
      const r = recorder();
      const cancel = runSequence(["Only."], r.handlers);
      cancel();
      r.end();
      expect(r.done).toBe(0);
    });
  });

  describe("when synthesis fails", () => {
    /** The whole remainder degrades, rather than the step restarting or the rest being dropped. */
    it("reads the failed sentence and every one after it", () => {
      const r = recorder();
      runSequence(THREE, r.handlers);
      r.fail();

      expect(r.shown).toEqual(["One."]);
      r.finishRead();
      vi.advanceTimersByTime(500);
      expect(r.shown).toEqual(["One.", "Two."]);
      expect(r.spoken).toEqual(["One."]);
    });

    it("still finishes exactly once after degrading", () => {
      const r = recorder();
      runSequence(["Only."], r.handlers);
      r.fail();
      r.finishRead();
      expect(r.done).toBe(1);
    });
  });

  describe("resuming", () => {
    it("starts from the sentence it is given", () => {
      const r = recorder();
      runSequence(THREE, r.handlers, 1);
      expect(r.spoken).toEqual(["Two."]);
      expect(r.started).toEqual([1]);
    });

    it("finishes immediately when resumed past the end", () => {
      const r = recorder();
      runSequence(THREE, r.handlers, 9);
      expect(r.done).toBe(1);
      expect(r.spoken).toEqual([]);
    });
  });

  it("has nothing to say for an empty step", () => {
    const r = recorder();
    runSequence([], r.handlers);
    expect(r.done).toBe(1);
    expect(r.spoken).toEqual([]);
  });

  /**
   * Two identical sentences in one step are why the index travels with the text: the caller looks
   * its per-sentence reading time up by position, and `indexOf` would return the first one twice.
   */
  it("gives each handler the sentence's own position", () => {
    const r = recorder(0);
    const twice = ["Look.", "Look."];
    runSequence(twice, r.handlers);
    r.end();

    expect(r.spoken).toEqual(["Look.", "Look."]);
    expect(r.spokenAt).toEqual([0, 1]);
  });
});
