// @vitest-environment node
import { cleanText, graphemeCount as protocolGraphemeCount } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { CAPS } from "./sceneGraph";
import { boundLabel, cleanLabel, graphemeCount } from "./text";

/**
 * `text.ts` reimplements the protocol sanitizer because the sandbox bundle cannot afford Zod
 * (§3.11). A copy is only safe while it is pinned to the original, so this file imports BOTH and
 * asserts they agree wherever they are meant to — and states plainly where they are not.
 */

const ZWNJ = "‌";
const ZWJ = "‍";
const ZWSP = "​";
const RLO = "‮";

describe("graphemeCount", () => {
  it.each([
    ["ASCII", "sun", 3],
    // क्षत्रिय is 8 code points and 3 grapheme clusters (क्ष · त्रि · य). Counting code points would
    // charge Hindi nearly three times for this label, which is the ~38% average the docblock is
    // about — and this word is well past the average.
    ["a Devanagari conjunct word", "क्षत्रिय", 3],
    ["an emoji with a modifier", "👍🏽", 1],
    ["a family emoji joined by ZWJ", "👨‍👩‍👧", 1],
  ])("counts %s by visible character", (_name, value, expected) => {
    expect(graphemeCount(value)).toBe(expected);
  });

  it("agrees with the protocol implementation it mirrors", () => {
    for (const value of ["sun", "क्षत्रिय", "ऊर्जा", "कृषि", "👨‍👩‍👧", ""]) {
      expect(graphemeCount(value)).toBe(protocolGraphemeCount(value));
    }
  });
});

describe("cleanLabel", () => {
  it("keeps ZWJ and ZWNJ, because removing them spells a different word", () => {
    const halfForm = `क${ZWNJ}ष`;
    expect(cleanLabel(halfForm)).toBe(halfForm);
    expect(cleanLabel(`क${ZWJ}ष`)).toBe(`क${ZWJ}ष`);
  });

  it("removes a zero-width space", () => {
    expect(cleanLabel(`सूरज${ZWSP}की`)).toBe("सूरजकी");
  });

  /**
   * The case that justifies running this at all for text that reaches the DOM only as a text node:
   * U+202E reverses the display order of everything after it, so the label reads backwards on the
   * board without containing a single tag.
   */
  it("removes a bidi override", () => {
    expect(cleanLabel(`अ${RLO}ब`)).toBe("अब");
  });

  it("is idempotent, because the producer may have cleaned the text already", () => {
    const messy = `  क${ZWSP}ृषि  ‭ ऊर्जा  `;
    const once = cleanLabel(messy);
    expect(cleanLabel(once)).toBe(once);
  });

  /**
   * Removing the ZWSP leaves क adjacent to its nuqta, and the pair is then one visible character.
   *
   * Note what NFC does NOT do here, because it is easy to assert the wrong thing: it does not
   * produce the precomposed U+0958. That code point is in Unicode's composition-exclusion table, so
   * NFC DECOMPOSES it into क + ़ rather than the reverse. The canonical form of this label is the
   * two-code-point one, and the property that matters is that it is stable.
   */
  it("applies NFC on both sides of the strip", () => {
    const composed = cleanLabel(`क${ZWSP}़`);
    expect([...composed]).toHaveLength(2);
    expect(graphemeCount(composed)).toBe(1);
    expect(composed.normalize("NFC")).toBe(composed);
    expect(cleanLabel(composed)).toBe(composed);
  });

  it.each([
    ["a tab", "a\tb"],
    ["a newline", "a\nb"],
    ["a carriage return", "a\rb"],
  ])("collapses %s, unlike cleanText, because a label is one line", (_name, value) => {
    expect(cleanLabel(value)).toBe("a b");
  });

  /**
   * The one deliberate divergence from `cleanText`, stated rather than discovered later:
   * `cleanText` KEEPS tab/LF/CR so narration keeps its sentences. A board label is a single text
   * node on a single line, so it does not.
   */
  it("diverges from cleanText exactly on the newline, and nowhere else in these cases", () => {
    expect(cleanText("a\nb")).toContain("\n");
    expect(cleanLabel("a\nb")).not.toContain("\n");
    for (const value of [`सूरज${ZWSP}की`, `अ${RLO}ब`, `क${ZWNJ}ष`]) {
      expect(cleanLabel(value)).toBe(cleanText(value));
    }
  });

  it("collapses runs of space and trims, so padding cannot eat the cap", () => {
    expect(cleanLabel("  sun   and   leaf  ")).toBe("sun and leaf");
  });
});

describe("boundLabel", () => {
  it("leaves a label inside the cap untouched and reports no repair", () => {
    expect(boundLabel("सूरज की रोशनी", CAPS.label)).toEqual({
      text: "सूरज की रोशनी",
      truncated: false,
      stripped: false,
    });
  });

  it("holds the cap itself, so exactly 60 visible characters is not a repair", () => {
    const exact = "क".repeat(CAPS.label);
    const bounded = boundLabel(exact, CAPS.label);
    expect(bounded.truncated).toBe(false);
    expect(graphemeCount(bounded.text)).toBe(CAPS.label);
  });

  it("cuts one past the cap, and says it repaired rather than skipped", () => {
    const bounded = boundLabel("क".repeat(CAPS.label + 1), CAPS.label);
    expect(bounded.truncated).toBe(true);
    expect(graphemeCount(bounded.text)).toBe(CAPS.label);
  });

  /**
   * The reason the cut is measured in graphemes. A code-point cut at this boundary lands inside the
   * conjunct and leaves a dangling virama, which renders as a broken glyph on the board (C3).
   */
  it("cuts on a grapheme boundary, never inside a Devanagari conjunct", () => {
    // क्षत्रिय is क्ष · त्रि · य, so a 2-character cut keeps the first two clusters whole. A
    // code-point cut at the same count would stop after क + ् and leave a dangling virama, which
    // renders as a broken glyph.
    const bounded = boundLabel("क्षत्रिय", 2);
    expect(graphemeCount(bounded.text)).toBe(2);
    expect(bounded.text).toBe("क्षत्रि");
    expect(bounded.text.normalize("NFC")).toBe(bounded.text);
    expect(bounded.text.endsWith("्")).toBe(false);
  });

  it("reports a strip separately from a truncation", () => {
    expect(boundLabel(`सूरज${ZWSP}`, CAPS.label).stripped).toBe(true);
    expect(boundLabel("sun", CAPS.label).stripped).toBe(false);
  });

  it("does not leave a trailing space where the cut landed after a word", () => {
    const bounded = boundLabel("sun and leaf", 4);
    expect(bounded.text).toBe("sun");
    expect(bounded.truncated).toBe(true);
  });
});
