// @vitest-environment node
import { LANGUAGES } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { selectVoice } from "./voiceSelection";

/**
 * **This file was the characterisation net, and it has now done its job.**
 *
 * The previous commit pinned what `selectVoice` did with no `lang` argument at all. This commit
 * rewrote it, and the diff of this file is the record of exactly which English behaviours moved:
 * the two marked CHANGED below, and nothing else. Every other assertion here is the same as it
 * was, which is the point of having written them first.
 */

function voice(name: string, lang: string): SpeechSynthesisVoice {
  return {
    name,
    lang,
    default: false,
    localService: true,
    voiceURI: `${name}:${lang}`,
  } as SpeechSynthesisVoice;
}

const GOOGLE_UK = voice("Google UK English Female", "en-GB");
const SAMANTHA = voice("Samantha", "en-US");
const PLAIN_US = voice("Microsoft David", "en-US");
const BARE_EN = voice("Some Voice", "en");
const HEERA_IN = voice("Microsoft Heera", "en-IN");
const KALPANA = voice("Microsoft Kalpana", "hi-IN");
const SWARA = voice("Microsoft Swara Online (Natural)", "hi-IN");
const FRENCH = voice("Amelie", "fr-FR");

describe("selectVoice, for English", () => {
  it("prefers a voice whose name suggests quality", () => {
    expect(selectVoice([PLAIN_US, GOOGLE_UK], "en")).toBe(GOOGLE_UK);
    expect(selectVoice([PLAIN_US, SAMANTHA], "en")).toBe(SAMANTHA);
  });

  it("keeps the browser's own order on a tie", () => {
    // Strictly-greater comparison, so the first of two equals wins — and the browser puts its
    // default first. Unchanged from the previous behaviour, deliberately.
    expect(selectVoice([GOOGLE_UK, SAMANTHA], "en")).toBe(GOOGLE_UK);
  });

  it("takes any English voice over a non-English one", () => {
    expect(selectVoice([FRENCH, PLAIN_US], "en")).toBe(PLAIN_US);
    expect(selectVoice([FRENCH, BARE_EN], "en")).toBe(BARE_EN);
  });

  /**
   * **CHANGED, deliberately (1 of 2).** The old code required a regional `en-` tag before it
   * would look at the name, so a well-named bare-`en` voice could only be found by the fallback
   * and won or lost on declaration position. Locale and name are separate questions now, so the
   * name counts wherever the language matches.
   */
  it("lets a good name win on a bare 'en' tag too, whatever the order", () => {
    const bareGoogle = voice("Google English Female", "en");
    expect(selectVoice([bareGoogle, PLAIN_US], "en")).toBe(bareGoogle);
    expect(selectVoice([PLAIN_US, bareGoogle], "en")).toBe(bareGoogle);
  });

  /**
   * **CHANGED, deliberately (2 of 2).** English now targets `en-IN`, not `en-US` — the
   * owner-proxy's call, because a bare `en` leaves Chrome to pick a default and Edge's recogniser
   * wants a full locale, and because the students this is for are in India. So an Indian English
   * voice outranks a US or UK one even when the US one has the better name.
   */
  it("prefers the Indian English locale over another region", () => {
    expect(LANGUAGES.en.speechLang).toBe("en-IN");
    expect(selectVoice([GOOGLE_UK, HEERA_IN], "en")).toBe(HEERA_IN);
    expect(selectVoice([SAMANTHA, PLAIN_US, HEERA_IN], "en")).toBe(HEERA_IN);
  });

  it("returns undefined when nothing is English", () => {
    expect(selectVoice([FRENCH, KALPANA], "en")).toBeUndefined();
    expect(selectVoice([], "en")).toBeUndefined();
  });
});

describe("selectVoice, for Hindi", () => {
  /** The defect the previous commit pinned: a Hindi lesson used to get no voice at all. */
  it("finds a Hindi voice where the old code found none", () => {
    expect(selectVoice([KALPANA], "hi")).toBe(KALPANA);
    expect(selectVoice([PLAIN_US, KALPANA], "hi")).toBe(KALPANA);
  });

  it("prefers the better-named Hindi voice", () => {
    expect(selectVoice([KALPANA, SWARA], "hi")).toBe(KALPANA);
    expect(selectVoice([voice("Hindi Voice", "hi-IN"), SWARA], "hi")).toBe(SWARA);
  });

  /**
   * It does NOT fall back to another language, and that is the important part. Narrating
   * Devanagari through an English voice produces sounds, not words; `undefined` is what lets the
   * caller say so and keep teaching in text.
   */
  it("returns undefined rather than an English voice", () => {
    expect(selectVoice([PLAIN_US, GOOGLE_UK, FRENCH], "hi")).toBeUndefined();
  });

  it("accepts a bare 'hi' tag as the same language", () => {
    const bare = voice("Some Hindi Voice", "hi");
    expect(selectVoice([bare], "hi")).toBe(bare);
    // ...but an exact `hi-IN` still outranks it.
    expect(selectVoice([bare, KALPANA], "hi")).toBe(KALPANA);
  });

  it("tolerates an underscore locale, which some engines report", () => {
    const underscored = voice("Kalpana", "hi_IN");
    expect(selectVoice([underscored], "hi")).toBe(underscored);
  });
});
