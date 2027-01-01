// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SPOKEN_FORM_LANGS, speechText, spokenForm } from "./spokenForm";

/**
 * V5's spoken-form assertion and the behaviour around it.
 *
 * The gate the plan writes (§3.4 rule (d)) is a NEGATIVE one: for a Hindi lesson, no digit, per
 * cent sign, degree sign, inequality or power reaches the synthesiser. It is stated that way
 * because the positive form — "is this the right Hindi?" — can only be answered by a native
 * reader, and is on the 1.19 agenda. What a test can prove is that nothing symbolic survives.
 */

/** Every character V5 names, in one string, in contexts that try to slip each one through. */
const FORBIDDEN = /[0-9०-९%°<>≤≥²³]/;

const ADVERSARIAL = [
  "पौधे 340 सेमी लंबे होते हैं और 50% पानी रखते हैं।",
  "पानी 100°C पर उबलता है, बर्फ -5°C पर जमती है, कोण 90° का है।",
  "गति 9.8 m/s² है, क्षेत्रफल 25 cm² है, आयतन 2 m³ और द्रव्यमान 2 kg।",
  "यदि 3 < 5 और 7 > 4 और x ≤ 10 और y ≥ 2 तो x² और y³ ज्ञात करो।",
  "५०% छात्रों ने १२ में से ९ अंक पाए।",
  "बल 5 N, ऊर्जा 20 J, धारा 2 A, वोल्टेज 9 V और आवृत्ति 50 Hz।",
  "सन 1947 में, 1,23,456 लोग, 3.5 लीटर पानी।",
];

/**
 * The same assertion on the COMPOSED function, which is what a provider actually calls.
 *
 * This is the gap that let a real bug ship. `cleanForSpeech` runs first, and its tag regex used to
 * match from the first `<` to the first `>` — so "यदि 3 < 5 और 7 > 4" reached the voice as
 * "यदि 3  4", with two whole comparisons deleted. Every test above passes `spokenForm` directly
 * and never saw it, and the negative assertion alone could not have caught it either: deleting a
 * `<` satisfies "no `<` survives" just as well as converting it does. So the content assertions
 * below are the other half, and they are the ones that fail if the strip ever widens again.
 */
describe("V5 on the real path: speechText", () => {
  it.each(ADVERSARIAL)("leaves no digit or symbol in %s", (text) => {
    expect(speechText(text, "hi")).not.toMatch(FORBIDDEN);
  });

  it("converts both Hindi comparisons instead of deleting them", () => {
    const spoken = speechText("यदि 3 < 5 और 7 > 4 तो बताओ।", "hi");
    expect(spoken).toContain("से छोटा");
    expect(spoken).toContain("से बड़ा");
    expect(spoken).not.toMatch(FORBIDDEN);
  });

  it("keeps a letter-operand comparison, the shape a tag regex cannot tell apart", () => {
    // `.claude/rules/validation.md`'s own example. The first narrowing of this regex still ate
    // it, because it was verified on digit operands only — where the space after `<` is what
    // saves them.
    expect(speechText("x<y और y>z", "hi")).not.toBe("xz");
    expect(speechText("a<b and c>d", "en")).toBe("a<b and c>d");
  });

  /**
   * An English behaviour change from the same fix, named rather than left to be noticed: `x<y`
   * used to be deleted in English too. English spoken form is identity, and V5 constrains Hindi
   * only, so the operands now simply reach the voice as written.
   */
  it("no longer deletes an English inequality", () => {
    expect(speechText("3 < 5 and 7 > 4", "en")).toBe("3 < 5 and 7 > 4");
  });

  it("still removes the markup it is there to remove", () => {
    expect(speechText("hello <b>world</b> and <br/> more", "en")).toBe("hello world and more");
  });
});

describe("V5: nothing symbolic reaches a Hindi utterance", () => {
  it.each(ADVERSARIAL)("leaves no digit or symbol in %s", (text) => {
    const spoken = spokenForm(text, "hi");
    expect(spoken).not.toMatch(FORBIDDEN);
  });

  it("is only claimed for the languages that rewrite numerals", () => {
    // English is identity on purpose, so the assertion above must NOT be asserted of it.
    expect([...SPOKEN_FORM_LANGS]).toEqual(["hi"]);
  });
});

describe("English is left alone", () => {
  it("hands the text through unchanged", () => {
    const text = "Water boils at 100°C and 50% of a leaf is water, at 9.8 m/s².";
    expect(spokenForm(text, "en")).toBe(text);
  });
});

describe("numbers with units", () => {
  it("reads the number and then the unit", () => {
    expect(spokenForm("2 kg", "hi")).toBe("दो किलोग्राम");
    expect(spokenForm("100°C", "hi")).toBe("एक सौ डिग्री सेल्सियस");
    expect(spokenForm("50%", "hi")).toBe("पचास प्रतिशत");
  });

  it("matches the longest unit first, so cm² is not cm followed by a power", () => {
    expect(spokenForm("25 cm²", "hi")).toBe("पच्चीस वर्ग सेंटीमीटर");
    expect(spokenForm("9.8 m/s²", "hi")).toBe("नौ दशमलव आठ मीटर प्रति सेकंड वर्ग");
    expect(spokenForm("60 km/h", "hi")).toBe("साठ किलोमीटर प्रति घंटा");
  });

  it("puts वर्ग and घन BEFORE the unit, as Hindi does", () => {
    expect(spokenForm("25 cm²", "hi")).toBe("पच्चीस वर्ग सेंटीमीटर");
    expect(spokenForm("2 m³", "hi")).toBe("दो घन मीटर");
  });

  /**
   * A unit is only a unit after a number. Without that rule a single Latin letter anywhere in
   * Hindi prose — a labelled point, an option, a variable — would be read as metres or seconds.
   */
  it("does not turn a stray Latin letter into a unit", () => {
    expect(spokenForm("बिंदु m से बिंदु s तक", "hi")).toBe("बिंदु m से बिंदु s तक");
  });
});

describe("comparisons", () => {
  /**
   * Hindi's से is a postposition: it attaches to the second operand, so the operands swap. Read
   * in source order, "3 < 5" would come out as "तीन से छोटा पाँच" — which tells the listener the
   * comparison backwards.
   */
  it("swaps the operands around से", () => {
    expect(spokenForm("3 < 5", "hi")).toBe("तीन पाँच से छोटा");
    expect(spokenForm("7 > 4", "hi")).toBe("सात चार से बड़ा");
    expect(spokenForm("x ≤ 10", "hi")).toBe("x दस से छोटा या बराबर");
  });

  it("still removes the symbol when the operands are too complex to swap", () => {
    // The wording degrades, the guarantee does not: no `<` survives into the utterance.
    const spoken = spokenForm("3x + 1 < 5y", "hi");
    expect(spoken).not.toMatch(FORBIDDEN);
    expect(spoken).toContain("से छोटा");
  });
});

describe("powers standing alone", () => {
  it("reads them without a postposition, because the next word decides the case", () => {
    // "x का वर्ग का मान" is wrong where "x वर्ग का मान" is right in every position.
    expect(spokenForm("x² का मान", "hi")).toBe("x वर्ग का मान");
  });
});

/**
 * THE DEVIATION, pinned as a fact rather than left as an assumption.
 *
 * §3.4 calls this transform "word-count-preserving so Tier-A/B caption indexes stay aligned".
 * It cannot be: reading 340 correctly takes three words where the source had one. Task 1.10 builds
 * the caption tiers and needs a source-word index to map a boundary event back to a caption word;
 * this test is here so that task starts from the measured truth instead of the plan's claim.
 */
describe("word count is NOT preserved", () => {
  it("grows by however many words the numeral needs", () => {
    const source = "340 सेमी";
    const spoken = spokenForm(source, "hi");
    expect(source.split(" ")).toHaveLength(2);
    expect(spoken.split(" ")).toHaveLength(4);
    expect(spoken).toBe("तीन सौ चालीस सेमी");
  });
});

describe("speechText, what a provider actually sends", () => {
  it("cleans the markup first, then writes the spoken form", () => {
    const spoken = speechText("**340** सेमी और [पानी](http://x.test) 50%", "hi");
    expect(spoken).toBe("तीन सौ चालीस सेमी और पानी पचास प्रतिशत");
  });

  it("does the cleaning for English too, and nothing else", () => {
    expect(speechText("**Water** boils at 100°C", "en")).toBe("Water boils at 100°C");
  });
});
