import { describe, expect, it } from "vitest";
import type { Cue, SceneVerb } from "../sceneGraph";
import {
  DEFAULT_DURATION_SECONDS,
  LOOP_CAP_SECONDS,
  fireCue,
  isSettled,
  progressOf,
  type CueTimes,
} from "./clock";

/**
 * The clock is pure, which is the whole reason it is a separate file: this repo's jsdom has no
 * `requestAnimationFrame`, so a clock that read the time from the DOM could not be asserted here
 * at all. Every case below is arithmetic over an elapsed-millisecond input.
 */

function verb(over: Partial<SceneVerb> = {}): SceneVerb {
  return {
    line: 2,
    verb: "pulse",
    target: "a",
    args: [],
    cue: null,
    delaySeconds: null,
    durationSeconds: 1,
    loop: false,
    ...over,
  };
}

const MOTION = { reducedMotion: false };
const REDUCED = { reducedMotion: true };
const NO_CUES: CueTimes = new Map();

describe("progressOf", () => {
  it("runs from 0 to 1 across the verb's duration", () => {
    const v = verb({ durationSeconds: 2 });
    expect(progressOf(v, 0, NO_CUES, MOTION)).toBe(0);
    expect(progressOf(v, 1000, NO_CUES, MOTION)).toBe(0.5);
    expect(progressOf(v, 2000, NO_CUES, MOTION)).toBe(1);
  });

  /** A finished `fade` must hold its end state, or the node snaps back on the next frame. */
  it("holds at 1 after the duration rather than reporting nothing", () => {
    expect(progressOf(verb({ durationSeconds: 1 }), 9000, NO_CUES, MOTION)).toBe(1);
  });

  it("uses the default duration when the scene gave none", () => {
    const v = verb({ durationSeconds: null });
    const half = (DEFAULT_DURATION_SECONDS * 1000) / 2;
    expect(progressOf(v, half, NO_CUES, MOTION)).toBe(0.5);
  });

  it("waits out a +delay before starting", () => {
    const v = verb({ delaySeconds: 1, durationSeconds: 1 });
    expect(progressOf(v, 500, NO_CUES, MOTION)).toBeNull();
    expect(progressOf(v, 1000, NO_CUES, MOTION)).toBe(0);
    expect(progressOf(v, 1500, NO_CUES, MOTION)).toBe(0.5);
  });

  it("treats an explicit ~0 as already finished", () => {
    expect(progressOf(verb({ durationSeconds: 0 }), 0, NO_CUES, MOTION)).toBe(1);
  });
});

describe("progressOf with cues", () => {
  const sentence = (index: number): Cue => ({ at: "sentence", index });

  it("does not start a cued verb until its sentence has fired", () => {
    const v = verb({ cue: sentence(2) });
    expect(progressOf(v, 5000, NO_CUES, MOTION)).toBeNull();
  });

  it("starts from the moment its sentence fired, not from the clock's zero", () => {
    const v = verb({ cue: sentence(2), durationSeconds: 1 });
    const cues: CueTimes = new Map([[2, 4000]]);
    expect(progressOf(v, 4000, cues, MOTION)).toBe(0);
    expect(progressOf(v, 4500, cues, MOTION)).toBe(0.5);
  });

  /** A second cue is a time, so the clock needs no message from the host to resolve it. */
  it("resolves a @<sec> cue from elapsed time alone", () => {
    const v = verb({ cue: { at: "second", seconds: 3 }, durationSeconds: 1 });
    expect(progressOf(v, 2000, NO_CUES, MOTION)).toBeNull();
    expect(progressOf(v, 3500, NO_CUES, MOTION)).toBe(0.5);
  });

  it("adds a +delay on top of the cue", () => {
    const v = verb({ cue: sentence(1), delaySeconds: 1, durationSeconds: 1 });
    const cues: CueTimes = new Map([[1, 2000]]);
    expect(progressOf(v, 2500, cues, MOTION)).toBeNull();
    expect(progressOf(v, 3000, cues, MOTION)).toBe(0);
  });
});

describe("looping", () => {
  it("cycles while running", () => {
    const v = verb({ durationSeconds: 1, loop: true });
    expect(progressOf(v, 1500, NO_CUES, MOTION)).toBe(0.5);
    expect(progressOf(v, 2500, NO_CUES, MOTION)).toBe(0.5);
  });

  /** R11. The cap is the clock's, so no verb can opt out of it. */
  it("stops at the loop cap and rests at the end of a cycle", () => {
    const v = verb({ durationSeconds: 1, loop: true });
    const atCap = LOOP_CAP_SECONDS * 1000;
    expect(progressOf(v, atCap - 500, NO_CUES, MOTION)).toBe(0.5);
    expect(progressOf(v, atCap, NO_CUES, MOTION)).toBe(1);
    expect(progressOf(v, atCap + 60_000, NO_CUES, MOTION)).toBe(1);
  });

  it("counts the cap from the verb's own start, not the clock's", () => {
    const v = verb({ cue: { at: "second", seconds: 5 }, durationSeconds: 1, loop: true });
    const atCap = 5000 + LOOP_CAP_SECONDS * 1000;
    expect(progressOf(v, atCap - 500, NO_CUES, MOTION)).toBe(0.5);
    expect(progressOf(v, atCap, NO_CUES, MOTION)).toBe(1);
  });
});

describe("reduced motion", () => {
  it("finishes a verb immediately instead of animating it", () => {
    expect(progressOf(verb({ durationSeconds: 5 }), 0, NO_CUES, REDUCED)).toBe(1);
  });

  it("never loops", () => {
    const v = verb({ durationSeconds: 1, loop: true });
    expect(progressOf(v, 1500, NO_CUES, REDUCED)).toBe(1);
  });

  /**
   * The correction that earned its own review round: keeping SEQUENCING is the point. Jumping every
   * verb to t=0 would land `@s1 hi a` and `@s2 hi b` on the same instant, which teaches a different
   * thing. §8 asks for less motion, not less teaching.
   */
  it("still waits for a cue, so two cued verbs do not collapse onto one instant", () => {
    const first = verb({ cue: { at: "sentence", index: 1 } });
    const second = verb({ cue: { at: "sentence", index: 2 } });
    const cues: CueTimes = new Map([[1, 1000]]);
    expect(progressOf(first, 1000, cues, REDUCED)).toBe(1);
    expect(progressOf(second, 1000, cues, REDUCED)).toBeNull();
  });

  it("still waits out a +delay", () => {
    const v = verb({ delaySeconds: 2 });
    expect(progressOf(v, 1000, NO_CUES, REDUCED)).toBeNull();
    expect(progressOf(v, 2000, NO_CUES, REDUCED)).toBe(1);
  });
});

describe("fireCue", () => {
  it("stamps the fired index with the current instant", () => {
    expect(fireCue(NO_CUES, 0, 1200).get(0)).toBe(1200);
  });

  /**
   * Catch-up. A picture that lands during sentence 2 must run its `@s0` and `@s1` verbs at once, or
   * they never run at all — narration does not wait for the board.
   */
  it("fires every earlier index too, so a late picture is not stuck", () => {
    const cues = fireCue(NO_CUES, 2, 5000);
    expect([...cues.keys()].sort()).toEqual([0, 1, 2]);
  });

  it("keeps the original time of an index that already fired", () => {
    const cues = fireCue(fireCue(NO_CUES, 0, 1000), 2, 5000);
    expect(cues.get(0)).toBe(1000);
    expect(cues.get(2)).toBe(5000);
  });

  /** `-1` is the host's "nothing is being spoken", which must not fire sentence 0. */
  it("ignores a negative index", () => {
    expect(fireCue(NO_CUES, -1, 1000).size).toBe(0);
  });

  it("does not mutate the map it was given", () => {
    fireCue(NO_CUES, 3, 1000);
    expect(NO_CUES.size).toBe(0);
  });
});

describe("isSettled", () => {
  it("is false while a verb is still running", () => {
    expect(isSettled([verb({ durationSeconds: 2 })], 1000, NO_CUES, MOTION)).toBe(false);
  });

  it("is true once every verb has finished", () => {
    expect(isSettled([verb({ durationSeconds: 1 })], 2000, NO_CUES, MOTION)).toBe(true);
  });

  /** An unfired cue is not settled: the host may still speak that sentence. */
  it("is false while a cue has not fired, however long the clock has run", () => {
    const v = verb({ cue: { at: "sentence", index: 4 } });
    expect(isSettled([v], 60_000, NO_CUES, MOTION)).toBe(false);
  });

  it("waits for the loop cap before settling a looping verb", () => {
    const v = verb({ durationSeconds: 1, loop: true });
    expect(isSettled([v], 5000, NO_CUES, MOTION)).toBe(false);
    expect(isSettled([v], LOOP_CAP_SECONDS * 1000, NO_CUES, MOTION)).toBe(true);
  });

  it("settles a looping verb at once under reduced motion", () => {
    const v = verb({ durationSeconds: 1, loop: true });
    expect(isSettled([v], 0, NO_CUES, REDUCED)).toBe(true);
  });

  it("is true for a scene with no verbs at all", () => {
    expect(isSettled([], 0, NO_CUES, MOTION)).toBe(true);
  });
});
