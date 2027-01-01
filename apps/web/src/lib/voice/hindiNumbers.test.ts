// @vitest-environment node
import { describe, expect, it } from "vitest";
import { hindiCardinal, hindiNumber, toLatinDigits } from "./hindiNumbers";

/**
 * The table first, then the arithmetic built on it.
 *
 * Every expected value here was read off a run of the real function and checked by hand against
 * the NCERT forms, not predicted — the table is 100 hand-transcribed words and a typo in it is
 * invisible to any amount of reasoning about the code. A native reader still has to confirm the
 * spellings at the 1.19 review; these tests can only prove the arithmetic and the plumbing.
 */

describe("the 0-99 table", () => {
  it("has exactly one word for every number below a hundred", () => {
    const words = Array.from({ length: 100 }, (_, n) => hindiCardinal(n));
    expect(words).toHaveLength(100);
    expect(words.filter((word) => word.length > 0)).toHaveLength(100);
    expect(words.some((word) => word.includes(" "))).toBe(false);
  });

  it("has no duplicates, which is how a mis-transcribed decade shows up", () => {
    const words = Array.from({ length: 100 }, (_, n) => hindiCardinal(n));
    expect(new Set(words).size).toBe(100);
  });

  it("is entirely Devanagari", () => {
    for (let n = 0; n < 100; n += 1) {
      expect(hindiCardinal(n)).toMatch(/^[ऀ-ॿ]+$/);
    }
  });

  it("reads the decade boundaries", () => {
    expect(hindiCardinal(0)).toBe("शून्य");
    expect(hindiCardinal(9)).toBe("नौ");
    expect(hindiCardinal(19)).toBe("उन्नीस");
    expect(hindiCardinal(40)).toBe("चालीस");
    expect(hindiCardinal(41)).toBe("इकतालीस");
    expect(hindiCardinal(99)).toBe("निन्यानवे");
  });
});

describe("hundreds and Indian grouping", () => {
  it("builds hundreds", () => {
    expect(hindiCardinal(101)).toBe("एक सौ एक");
    expect(hindiCardinal(340)).toBe("तीन सौ चालीस");
    expect(hindiCardinal(999)).toBe("नौ सौ निन्यानवे");
  });

  it("groups by हज़ार, लाख and करोड़, not by thousand-million-billion", () => {
    expect(hindiCardinal(1_500)).toBe("एक हज़ार पाँच सौ");
    expect(hindiCardinal(123_456)).toBe("एक लाख तेईस हज़ार चार सौ छप्पन");
    expect(hindiCardinal(10_000_000)).toBe("एक करोड़");
    // The Western reading would be "one hundred twenty-three thousand…"; Hindi says लाख first.
    expect(hindiCardinal(123_456)).toContain("लाख");
    expect(hindiCardinal(123_456)).not.toContain("सौ तेईस हज़ार");
  });

  /**
   * The bug this test exists for: a zero remainder used to be spoken, giving "एक सौ शून्य" for
   * 100 and "एक हज़ार पाँच सौ शून्य" for 1500. Zero is a word when it is the number and silence
   * when it is the tail of one.
   */
  it("says nothing for a zero remainder, but still says शून्य for zero itself", () => {
    expect(hindiCardinal(100)).toBe("एक सौ");
    expect(hindiCardinal(1_000)).toBe("एक हज़ार");
    expect(hindiCardinal(100_000)).toBe("एक लाख");
    expect(hindiCardinal(0)).toBe("शून्य");
  });

  it("refuses a non-integer or negative rather than half-reading it", () => {
    expect(hindiCardinal(-1)).toBe("");
    expect(hindiCardinal(2.5)).toBe("");
  });
});

describe("hindiNumber, reading a numeral as written", () => {
  it("reads a decimal point and then the digits one by one", () => {
    expect(hindiNumber("3.5")).toBe("तीन दशमलव पाँच");
    expect(hindiNumber("9.81")).toBe("नौ दशमलव आठ एक");
  });

  it("reads a negative as ऋण, the textbook word", () => {
    expect(hindiNumber("-5")).toBe("ऋण पाँच");
  });

  it("accepts Devanagari digits and grouping commas", () => {
    expect(hindiNumber("१२")).toBe("बारह");
    expect(hindiNumber("1,23,456")).toBe("एक लाख तेईस हज़ार चार सौ छप्पन");
    expect(toLatinDigits("२०२७ में")).toBe("2027 में");
  });

  it("returns the input untouched when it cannot parse it", () => {
    // Speaking the digits is a worse outcome than spelling them, and a better one than a guess.
    expect(hindiNumber("abc")).toBe("abc");
    expect(hindiNumber("")).toBe("");
  });
});
