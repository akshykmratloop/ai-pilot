import { describe, expect, it } from "vitest";
import { LANG_CODES } from "./language";
import { LEVELS } from "./lesson";
import {
  DEFAULT_NATIVE_WPM,
  MAX_RATE,
  MIN_RATE,
  PACING,
  PACING_KEYS,
  SPEED_FACTORS,
  faster,
  midRate,
  slower,
  tempo,
} from "./pacing";

describe("the pacing table", () => {
  /**
   * `LEVELS` had exactly one consumer before this file — `LevelSchema` — and so, unlike
   * `LANG_CODES`, no test ever iterated it. A missing entry is already a compile error through the
   * `Record` annotation; this is the runtime half, and it is why the tuple now has a second reader.
   */
  it("has an entry for every level in every language", () => {
    expect(PACING_KEYS).toHaveLength(LEVELS.length * LANG_CODES.length);
    for (const [level, lang] of PACING_KEYS) {
      expect(PACING[level][lang]).toBeDefined();
    }
  });

  it("asks a younger student for fewer sentences and fewer words", () => {
    for (const lang of LANG_CODES) {
      const caps = LEVELS.map((level) => PACING[level][lang].sentenceCap);
      const words = LEVELS.map((level) => PACING[level][lang].stepWords[1]);
      expect(caps).toEqual([...caps].sort((a, b) => a - b));
      expect(words).toEqual([...words].sort((a, b) => a - b));
    }
  });

  it("gives a younger student longer pauses and more time to read", () => {
    for (const lang of LANG_CODES) {
      const gaps = LEVELS.map((level) => PACING[level][lang].gapMs);
      const perWord = LEVELS.map((level) => PACING[level][lang].fallbackMsPerWord);
      expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
      expect(perWord).toEqual([...perWord].sort((a, b) => b - a));
    }
  });

  it("keeps every band and word range the right way round", () => {
    for (const [level, lang] of PACING_KEYS) {
      const pacing = PACING[level][lang];
      expect(pacing.stepWords[0]).toBeLessThan(pacing.stepWords[1]);
      expect(pacing.sentenceCap).toBeLessThan(pacing.hardCap);
      expect(pacing.newTerms).toBeGreaterThan(0);
      if (pacing.rate.kind === "fraction") {
        expect(pacing.rate.band[0]).toBeLessThan(pacing.rate.band[1]);
      } else {
        expect(pacing.rate.wpmTarget).toBeGreaterThan(0);
      }
    }
  });

  /** Hindi is read slower than the same level's English, which is the whole reason for two entries. */
  it("asks less of a Hindi step than of the same English step", () => {
    for (const level of LEVELS) {
      expect(PACING[level].hi.sentenceCap).toBeLessThan(PACING[level].en.sentenceCap);
      expect(PACING[level].hi.stepWords[1]).toBeLessThan(PACING[level].en.stepWords[1]);
    }
  });
});

describe("the speed control", () => {
  /**
   * V5's stepping assertion. The tuple is pinned by value because getting it wrong is how the
   * first draft of this task deleted "faster", which Part 1's D4 asks for in the owner's own words.
   */
  it("has the four rungs Part 1 and Part 4 between them require", () => {
    expect(SPEED_FACTORS).toEqual([0.7, 0.85, 1.0, 1.25]);
  });

  it("steps one rung at a time and stops at each end", () => {
    expect(slower(1.25)).toBe(1.0);
    expect(slower(1.0)).toBe(0.85);
    expect(slower(0.85)).toBe(0.7);
    expect(slower(0.7)).toBe(0.7);
    expect(faster(0.7)).toBe(0.85);
    expect(faster(1.0)).toBe(1.25);
    expect(faster(1.25)).toBe(1.25);
  });
});

describe("tempo", () => {
  it("takes the midpoint of a Hindi band", () => {
    expect(midRate([0.8, 0.89])).toBeCloseTo(0.845, 5);
    expect(tempo("early", "hi", 1.0).rate).toBeCloseTo(0.845, 5);
  });

  it("divides an English target by the voice's own pace", () => {
    // 128 wpm wanted of a voice that reads 160 at rate 1.
    expect(tempo("primary", "en", 1.0).rate).toBeCloseTo(0.8, 5);
    expect(tempo("primary", "en", 1.0, 128).rate).toBeCloseTo(1.0, 5);
  });

  it("leaves the pauses alone when nothing was clamped", () => {
    const at = tempo("primary", "en", 1.0);
    expect(at.rate).toBeCloseTo(at.target, 5);
    expect(at.gapMs).toBe(PACING.primary.en.gapMs);
    expect(at.thinkMs).toBe(PACING.primary.en.thinkMs);
  });

  it("scales every pause by the speed factor", () => {
    const slow = tempo("senior", "hi", 1.0);
    const slowest = tempo("senior", "hi", 0.7);
    // 0.7 speed is a 1/0.7 longer lesson, pauses included.
    expect(slowest.gapMs).toBeCloseTo(slow.gapMs / 0.7, 0);
    expect(slowest.thinkMs).toBeCloseTo(slow.thinkMs / 0.7, 0);
  });

  /**
   * The case the rate-floor rule exists for, and it is not hypothetical: the slowest rung for the
   * youngest English student already asks for 0.49, below what the engine accepts.
   */
  it("lengthens the gaps when speech cannot slow down any further", () => {
    const at = tempo("early", "en", 0.7);
    expect(at.target).toBeCloseTo(0.49, 5);
    expect(at.rate).toBe(MIN_RATE);
    // Longer than the speed factor alone would give, because the voice is 0.5/0.49 too fast.
    expect(at.gapMs).toBeGreaterThan(Math.round(PACING.early.en.gapMs / 0.7));
    expect(at.gapMs).toBe(Math.round((PACING.early.en.gapMs / 0.7) * (MIN_RATE / 0.49)));
  });

  /** The same rule at the other end, which §3.8 does not state but which follows from it. */
  it("shortens the gaps when speech cannot speed up any further", () => {
    const at = tempo("senior", "en", 1.25, 80);
    expect(at.target).toBeGreaterThan(MAX_RATE);
    expect(at.rate).toBe(MAX_RATE);
    expect(at.gapMs).toBeLessThan(Math.round(PACING.senior.en.gapMs / 1.25));
  });

  it("never asks the synthesiser for a rate it rejects", () => {
    for (const [level, lang] of PACING_KEYS) {
      for (const factor of SPEED_FACTORS) {
        for (const native of [60, DEFAULT_NATIVE_WPM, 400]) {
          const { rate } = tempo(level, lang, factor, native);
          expect(rate).toBeGreaterThanOrEqual(MIN_RATE);
          expect(rate).toBeLessThanOrEqual(MAX_RATE);
        }
      }
    }
  });

  it("reads a shown narration more slowly for a younger student", () => {
    expect(tempo("early", "en", 1.0).msPerWord).toBeGreaterThan(
      tempo("senior", "en", 1.0).msPerWord,
    );
  });
});
