// @vitest-environment node
import { describe, expect, it } from "vitest";
import { splitSentences } from "./sentences";

/**
 * The primitive the voice layer did not have. `chunkText` looks like a sentence splitter and is
 * not: it returns the whole string untouched under 180 characters, because it exists for Chrome's
 * truncation bug rather than for pacing.
 */

describe("splitSentences", () => {
  it("splits English on its own sentence enders", () => {
    expect(splitSentences("One. Two! Three?", "en")).toEqual(["One.", "Two!", "Three?"]);
  });

  /**
   * The danda. Hindi does not end a statement with a full stop, so a splitter that did not read
   * `sentenceEnd` would see one enormous sentence — which is what the chunker did before 1.6.
   */
  it("splits Hindi on the danda", () => {
    expect(splitSentences("यह पहला है। यह दूसरा है।", "hi")).toEqual(["यह पहला है।", "यह दूसरा है।"]);
  });

  it("does not treat the danda as an ender in English", () => {
    expect(splitSentences("One। Two।", "en")).toEqual(["One। Two।"]);
  });

  it("keeps a run of enders with its own sentence", () => {
    expect(splitSentences("Really?! Yes... Sure.", "en")).toEqual(["Really?!", "Yes...", "Sure."]);
  });

  it("returns a tail with no terminal punctuation", () => {
    expect(splitSentences("One. And then two", "en")).toEqual(["One.", "And then two"]);
  });

  it("keeps an initial attached to its sentence", () => {
    expect(splitSentences("J. Bose measured it.", "en")).toEqual(["J. Bose measured it."]);
  });

  /**
   * Pinned as the KNOWN behaviour rather than hidden. A multi-letter abbreviation does split, and
   * the cost is one extra inter-sentence gap and a short caption line — not a wrong lesson. The
   * alternative is a closed list of titles that rots, and `SPOKEN_STYLE` asks the model for plain
   * conversational prose, so these are rare in narration to begin with.
   */
  it("splits after a multi-letter abbreviation, which is accepted", () => {
    expect(splitSentences("Dr. Bose measured it.", "en")).toEqual(["Dr.", "Bose measured it."]);
  });

  it("has nothing to say about an empty or blank string", () => {
    expect(splitSentences("", "en")).toEqual([]);
    expect(splitSentences("   ", "en")).toEqual([]);
  });

  it("drops the whitespace between sentences, not inside them", () => {
    expect(splitSentences("One.    Two is longer.", "en")).toEqual(["One.", "Two is longer."]);
  });

  /** Every sentence put together again is the original, modulo the whitespace between them. */
  it("loses no words", () => {
    const text = "पौधे भोजन बनाते हैं। सूरज मदद करता है! कैसे?";
    expect(splitSentences(text, "hi").join(" ")).toBe(text.replace(/\s+/g, " ").trim());
  });
});
