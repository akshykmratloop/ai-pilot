import { describe, expect, it } from "vitest";
import { selectVoice } from "./voiceSelection";

/**
 * **A characterisation test, written before the code it covers changes.**
 *
 * `selectVoice` and the chunker have had no test of any kind. The next commit rewrites both —
 * `selectVoice` to rank by locale instead of by English-only name matching, and the chunker to
 * break on the danda — and a rewrite with no net under it is how English regresses while every
 * assertion in the suite still passes. So this file pins what the code does TODAY, in English,
 * and is committed green before a line of it is touched.
 *
 * Everything asserted here is current behaviour, including the parts that are wrong: the name
 * pattern is English-only, and `hi-IN` voices are invisible to it. That is the point.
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
const KALPANA = voice("Microsoft Kalpana", "hi-IN");
const FRENCH = voice("Amelie", "fr-FR");

describe("selectVoice, as it behaves today", () => {
  it("prefers a regional English voice whose name matches the pattern", () => {
    expect(selectVoice([PLAIN_US, GOOGLE_UK])).toBe(GOOGLE_UK);
    expect(selectVoice([PLAIN_US, SAMANTHA])).toBe(SAMANTHA);
  });

  it("takes the first matching name, not the best one", () => {
    // Declaration order decides, so a worse voice listed earlier wins. Pinned because the
    // rewrite changes it deliberately, and a silent change would be indistinguishable.
    expect(selectVoice([GOOGLE_UK, SAMANTHA])).toBe(GOOGLE_UK);
  });

  it("falls back to any voice whose lang starts with 'en', including a bare tag", () => {
    expect(selectVoice([FRENCH, PLAIN_US])).toBe(PLAIN_US);
    expect(selectVoice([FRENCH, BARE_EN])).toBe(BARE_EN);
  });

  /**
   * The name pattern requires a REGIONAL tag (`en-`), so a bare `en` never reaches it — it can
   * only be found by the fallback, which takes the first `en*` voice in declaration order. So a
   * well-named bare-tag voice wins for the wrong reason: position, not quality. Pinned because
   * the rewrite stops treating `en` and `en-US` as different kinds of thing.
   */
  it("cannot match the name pattern on a bare 'en' tag, and falls back by position", () => {
    const bareGoogle = voice("Google English Female", "en");
    expect(selectVoice([bareGoogle, PLAIN_US])).toBe(bareGoogle);
    expect(selectVoice([PLAIN_US, bareGoogle])).toBe(PLAIN_US);
  });

  it("returns undefined when nothing is English", () => {
    expect(selectVoice([FRENCH, KALPANA])).toBeUndefined();
    expect(selectVoice([])).toBeUndefined();
  });

  /**
   * The defect this whole commit exists to fix, asserted as current behaviour rather than
   * described in a comment: a Hindi lesson gets no voice at all, because the only question this
   * function asks is "is it English?".
   */
  it("is blind to a Hindi voice even when one is present", () => {
    expect(selectVoice([KALPANA])).toBeUndefined();
    expect(selectVoice([KALPANA, PLAIN_US])).toBe(PLAIN_US);
  });
});
