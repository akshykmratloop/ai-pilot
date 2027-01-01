// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { blendWpm, estimateDurationMs, wordAtChar, wordAtElapsed, wordStarts } from "./wordClock";
import {
  noteSentencePace,
  noteWordBoundary,
  pacedWpm,
  resetVoiceCalibration,
  speakingTier,
} from "./voiceCalibration";

describe("wordStarts", () => {
  it("finds the first character of every word", () => {
    expect(wordStarts("one two three")).toEqual([0, 4, 8]);
  });

  it("is not fooled by runs of whitespace or leading space", () => {
    expect(wordStarts("  one   two ")).toEqual([2, 8]);
  });

  it("handles Devanagari, where a word is still space-separated", () => {
    expect(wordStarts("पौधे भोजन बनाते")).toEqual([0, 5, 10]);
  });

  it("has nothing to find in an empty or blank sentence", () => {
    expect(wordStarts("")).toEqual([]);
    expect(wordStarts("   ")).toEqual([]);
  });
});

describe("wordAtChar", () => {
  const starts = wordStarts("one two three");

  it("maps a character index onto its word", () => {
    expect(wordAtChar(starts, 0)).toBe(0);
    expect(wordAtChar(starts, 3)).toBe(0); // the space after "one" still belongs to it
    expect(wordAtChar(starts, 4)).toBe(1);
    expect(wordAtChar(starts, 12)).toBe(2);
  });

  it("clamps past the end rather than running off it", () => {
    expect(wordAtChar(starts, 999)).toBe(2);
  });
});

describe("wordAtElapsed", () => {
  const sentence = "photosynthesis is how plants eat";
  const starts = wordStarts(sentence);
  const chars = sentence.length;

  it("starts at the first word and ends at the last", () => {
    expect(wordAtElapsed(starts, chars, 0, 1000)).toBe(0);
    expect(wordAtElapsed(starts, chars, 1000, 1000)).toBe(starts.length - 1);
  });

  /**
   * Proportional to characters, not to word count: a word-count clock would be a quarter of the
   * way through after "photosynthesis" when that word alone is nearly half the sentence.
   */
  it("gives a long word the time a long word takes", () => {
    const quarter = wordAtElapsed(starts, chars, 250, 1000);
    expect(quarter).toBe(0);
  });

  it("never runs past the end, however late the tick", () => {
    expect(wordAtElapsed(starts, chars, 99_999, 1000)).toBe(starts.length - 1);
  });

  it("falls to the last word when the duration is unknown", () => {
    expect(wordAtElapsed(starts, chars, 10, 0)).toBe(starts.length - 1);
  });

  it("has no word to point at in an empty sentence", () => {
    expect(wordAtElapsed([], 0, 10, 100)).toBe(0);
  });
});

describe("estimateDurationMs", () => {
  it("is words over pace, scaled by the utterance rate", () => {
    expect(estimateDurationMs(120, 120, 1)).toBe(60_000);
    expect(estimateDurationMs(120, 120, 2)).toBe(30_000);
  });

  it("refuses to divide by a pace or rate of zero", () => {
    expect(estimateDurationMs(10, 0, 1)).toBe(0);
    expect(estimateDurationMs(10, 120, 0)).toBe(0);
    expect(estimateDurationMs(0, 120, 1)).toBe(0);
  });
});

describe("blendWpm", () => {
  it("takes the first observation as the whole truth", () => {
    expect(blendWpm(undefined, 60, 60_000, 1)).toBeCloseTo(60, 5);
  });

  /** Weighted to history, so one clipped sentence cannot teach the clock to race. */
  it("moves only part of the way towards a new observation", () => {
    const next = blendWpm(100, 200, 60_000, 1);
    expect(next).toBeGreaterThan(100);
    expect(next).toBeLessThan(200);
  });

  it("divides out the rate, so a slow reading is not mistaken for a slow voice", () => {
    expect(blendWpm(undefined, 60, 60_000, 0.5)).toBeCloseTo(120, 5);
  });

  it("ignores a sentence that reports no words or no time", () => {
    expect(blendWpm(100, 0, 60_000, 1)).toBe(100);
    expect(blendWpm(100, 60, 0, 1)).toBe(100);
  });
});

describe("voice calibration", () => {
  afterEach(resetVoiceCalibration);

  it("starts every voice on the clock, not on exact positions", () => {
    expect(speakingTier("urn:a")).toBe("B");
  });

  it("promotes a voice the moment it reports one word boundary", () => {
    noteWordBoundary("urn:a");
    expect(speakingTier("urn:a")).toBe("A");
  });

  it("keeps voices apart", () => {
    noteWordBoundary("urn:a");
    expect(speakingTier("urn:b")).toBe("B");
  });

  it("treats every unnamed voice as the same one", () => {
    noteWordBoundary(null);
    expect(speakingTier(null)).toBe("A");
  });

  it("assumes a pace until the voice has said something", () => {
    expect(pacedWpm("urn:a")).toBeGreaterThan(0);
    noteSentencePace("urn:a", 60, 60_000, 1);
    expect(pacedWpm("urn:a")).toBeCloseTo(60, 0);
  });
});
