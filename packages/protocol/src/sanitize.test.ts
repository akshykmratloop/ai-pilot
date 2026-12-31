import { describe, expect, it } from "vitest";
import { boundedText, cleanText, graphemeCount } from "./sanitize";

/**
 * Every fixture used anywhere below, so idempotence is asserted over the whole set
 * rather than over a hand-picked few.
 */
const FIXTURES = [
  "5 < 10 और 20 > 15",
  "a<b और b>c",
  "x<y और y>z",
  "<script>alert(1)</script>Sun",
  "<img src=x onerror=alert(1)>",
  "  <b>Hi</b>   there \t ",
  "<b></b>",
  "<b>  </b>",
  "   \t  ",
  "",
  "क्\u200Cष",
  "क्\u200Dष",
  "a\tb\nc\rd",
  "\u212AELVIN",
  "अ\u202Eब",
  "a\u200Bb",
  "\uFEFFhi",
  "a\u2060b",
  "a\u2028b",
  "a\u2029b",
  "a\u00ADb",
  "a\u200Eb",
  "a\u2066b\u2069c",
  "a\u0000b",
  "a\u0085b",
  "a\n\n\n\n\nb",
  "क\u200Bा",
  "क्षत्रिय",
  "\u{E0020}hi",
];

describe("cleanText — angle brackets are text, not markup", () => {
  // The whole reason the regex tag strip was removed: these three are indistinguishable
  // from a tag by any tag-name pattern, and all three are real teaching text.
  it("leaves comparisons and Hindi sentences exactly as written", () => {
    expect(cleanText("5 < 10 और 20 > 15")).toBe("5 < 10 और 20 > 15");
    expect(cleanText("a<b और b>c")).toBe("a<b और b>c");
    expect(cleanText("x<y और y>z")).toBe("x<y और y>z");
    expect(cleanText("if 3<5 then 7>4")).toBe("if 3<5 then 7>4");
  });

  // Declared trade (see sanitize.ts): a literal tag survives as inert text. It is safe
  // because React renders it in a text node and `prompts/shared.ts` neutralises it
  // before any prompt — not because this function removed it.
  it("keeps a literal tag intact instead of manufacturing one", () => {
    expect(cleanText("<script>alert(1)</script>Sun")).toBe("<script>alert(1)</script>Sun");
    expect(cleanText("<img src=x onerror=alert(1)>")).toBe("<img src=x onerror=alert(1)>");
    // The old repeated strip walked a complete <img onerror> out of this by pass five.
    expect(cleanText("<<img src=x onerror=alert(1)>>")).toBe("<<img src=x onerror=alert(1)>>");
  });
});

describe("cleanText — what is kept", () => {
  it("keeps ZWNJ and ZWJ, which are load-bearing in Devanagari", () => {
    expect(cleanText("क्\u200Cष")).toBe("क्\u200Cष");
    expect(cleanText("क्\u200Dष")).toBe("क्\u200Dष");
  });

  it("keeps tab, newline and carriage return as real text", () => {
    // Tab and CR are horizontal space and collapse to one space; the newline survives.
    expect(cleanText("a\tb\nc\rd")).toBe("a b\nc d");
    expect(cleanText("line one\nline two")).toBe("line one\nline two");
  });

  it("collapses runs of blank lines but keeps paragraph breaks", () => {
    expect(cleanText("a\n\n\n\n\nb")).toBe("a\n\nb");
    expect(cleanText("a\n\nb")).toBe("a\n\nb");
  });
});

describe("cleanText — what is stripped, one case per invisible class", () => {
  it.each([
    ["ZWSP U+200B", "a\u200Bb"],
    ["LRM U+200E", "a\u200Eb"],
    ["RLM U+200F", "a\u200Fb"],
    ["word joiner U+2060", "a\u2060b"],
    ["invisible times U+2062", "a\u2062b"],
    ["isolates U+2066/U+2069", "a\u2066b\u2069"],
    ["soft hyphen U+00AD", "a\u00ADb"],
    ["BOM U+FEFF", "a\uFEFFb"],
    ["tag char U+E0020", "a\u{E0020}b"],
    ["NUL U+0000", "a\u0000b"],
    ["C1 NEL U+0085", "a\u0085b"],
    ["line separator U+2028", "a\u2028b"],
    ["paragraph separator U+2029", "a\u2029b"],
  ])("removes %s", (_name, input) => {
    expect(cleanText(input)).toBe("ab");
  });

  // The one that is not merely cosmetic: RLO reverses display order, so 'अ<RLO>ब'
  // reads back to front on the board while comparing equal to the honest string.
  it("removes the U+202E display-order flip", () => {
    expect(cleanText("अ\u202Eब")).toBe("अब");
    expect(cleanText("report\u202Efdp.exe")).toBe("reportfdp.exe");
  });

  // U+E0000 is UNASSIGNED (\p{Cn}), not \p{Cf}, so it is not matched and survives as
  // text. Only the assigned tag characters U+E0001 and U+E0020..U+E007F are stripped.
  it("does not claim to strip the unassigned U+E0000", () => {
    expect(cleanText("a\u{E0000}b")).toBe("a\u{E0000}b");
    expect(cleanText("a\u{E0001}b")).toBe("ab");
  });
});

describe("cleanText — normalization", () => {
  // U+212A KELVIN SIGN has a singleton canonical decomposition to U+004B, so this
  // proves NFC runs at all. No control or format character has a canonical
  // decomposition from an ordinary character, so "NFC before the strip" cannot be
  // proven by any input; the second pass below is what the order actually buys.
  it("normalizes compatibility-looking singletons (NFC runs)", () => {
    expect(cleanText("\u212AELVIN")).toBe("KELVIN");
    // Angstrom sign U+212B composes to U+00C5; written as escapes because the two are
    // visually identical and the assertion would otherwise read as a tautology.
    expect(cleanText("\u212B")).toBe("\u00C5");
  });

  // Removing an invisible can leave two characters adjacent that NFC then composes.
  // Without the second pass this function would not be idempotent.
  it("re-normalizes after the strip so a split conjunct recomposes", () => {
    const split = "क\u200Bा";
    expect(cleanText(split)).toBe("का");
    expect(graphemeCount(cleanText(split))).toBe(1);
  });
});

describe("cleanText — invariants", () => {
  it("never returns a whitespace-only string", () => {
    for (const input of ["   \t  ", "\n\n\n", " \u200B ", "<b>  </b>  "]) {
      const out = cleanText(input);
      expect(out === "" || out.trim() === out).toBe(true);
      expect(/^\s+$/.test(out)).toBe(false);
    }
  });

  it("is idempotent over every fixture", () => {
    for (const input of FIXTURES) {
      const once = cleanText(input);
      expect(cleanText(once)).toBe(once);
    }
  });
});

describe("graphemeCount", () => {
  // Counting code points would charge Hindi about 38% more than it charges English
  // for the same visible text, silently truncating Devanagari at every boundary.
  it("counts visible characters, not code points", () => {
    expect(graphemeCount("क्षत्रिय")).toBe(3);
    expect([..."क्षत्रिय"].length).toBe(8);
    expect(graphemeCount("कृषि")).toBe(2);
    expect(graphemeCount("ऊर्जा")).toBe(2);
    expect(graphemeCount("")).toBe(0);
  });
});

describe("boundedText", () => {
  const schema = boundedText(2, 4);

  it("measures the cap in graphemes so Devanagari is not penalised", () => {
    // 3 graphemes, 8 code points: a code-point cap of 4 would reject this.
    expect(schema.safeParse("क्षत्रिय").success).toBe(true);
    expect(schema.parse("क्षत्रिय")).toBe("क्षत्रिय");
    expect(schema.safeParse("कृषिकृषिकृषि").success).toBe(false);
  });

  it("applies the bounds after cleaning, not before", () => {
    expect(schema.parse("  ab \t ")).toBe("ab");
    // Six characters of invisible noise around two real ones still passes.
    expect(schema.parse("\u200Ba\uFEFFb\u00AD")).toBe("ab");
    // ...and text that is only noise fails the minimum rather than passing as blank.
    expect(schema.safeParse("\u200B\uFEFF\u00AD").success).toBe(false);
    expect(schema.safeParse("   ").success).toBe(false);
  });

  it("rejects rather than truncates, and bounds the work on junk input", () => {
    expect(schema.safeParse("abcde").success).toBe(false);
    // The raw cap (4x) refuses an oversized string before cleaning it.
    expect(schema.safeParse(" ".repeat(17)).success).toBe(false);
  });

  // Callers turn the issue code into the sentence a child reads, so a length error has to
  // stay a length error. `.refine()` reports `custom`, which read as "please check your
  // topic and try again" instead of "that's a long one".
  it("reports length problems as too_small and too_big, never custom", () => {
    const short = schema.safeParse("a");
    expect(short.success).toBe(false);
    expect(short.error?.issues[0]?.code).toBe("too_small");

    const long = schema.safeParse("abcde");
    expect(long.success).toBe(false);
    expect(long.error?.issues[0]?.code).toBe("too_big");

    // Also past the raw cap, where the plain string max rejects it first.
    const huge = schema.safeParse("a".repeat(100));
    expect(huge.error?.issues[0]?.code).toBe("too_big");

    // And for Devanagari, where the grapheme count is what decides.
    const hindi = schema.safeParse("कृषिकृषिकृषि");
    expect(hindi.error?.issues[0]?.code).toBe("too_big");
  });
});
