import { describe, expect, it } from "vitest";
import {
  LANGUAGES,
  LANG_CODES,
  LangCodeSchema,
  langAttributes,
  type LanguageCore,
} from "./language";

describe("LANGUAGES", () => {
  it("has an entry for every code, keyed by its own code", () => {
    for (const code of LANG_CODES) {
      expect(LANGUAGES[code].code).toBe(code);
    }
  });

  it("rejects a language it does not teach", () => {
    expect(LangCodeSchema.safeParse("hi").success).toBe(true);
    expect(LangCodeSchema.safeParse("ur").success).toBe(false);
    expect(LangCodeSchema.safeParse("hi-Latn").success).toBe(false);
  });

  /**
   * The speech tag is deliberately NOT `htmlLang`. A bare `en` leaves one of the two target
   * browsers to pick a default recogniser, so English is tagged regionally; this pins that the
   * two fields are allowed to disagree, which is the whole reason there are two of them.
   */
  it("tags speech regionally, independently of the document tag", () => {
    expect(LANGUAGES.en.htmlLang).toBe("en");
    expect(LANGUAGES.en.speechLang).toBe("en-IN");
    expect(LANGUAGES.hi.speechLang).toBe("hi-IN");
    for (const code of LANG_CODES) {
      expect(LANGUAGES[code].speechLang).toMatch(/^[a-z]{2}-[A-Z]{2}$/);
    }
  });

  it("knows Hindi is written in Devanagari and English is not", () => {
    expect(LANGUAGES.hi.script).toBe("Deva");
    expect(LANGUAGES.en.script).toBe("Latn");
  });

  /**
   * The gap this field closed: the speech chunker tested `/[.!?]/`, so a danda was not a
   * sentence boundary and long Hindi narration was cut at an arbitrary character.
   */
  it("counts the danda as a sentence end in Hindi, and keeps the Latin ones", () => {
    expect(LANGUAGES.hi.sentenceEnd).toContain("।");
    for (const char of ".!?") {
      expect(LANGUAGES.hi.sentenceEnd).toContain(char);
    }
    expect(LANGUAGES.en.sentenceEnd).not.toContain("।");
  });
});

describe("langAttributes", () => {
  it("reads the document tag, not the speech tag", () => {
    expect(langAttributes(LANGUAGES.hi)).toEqual({ lang: "hi-IN", dir: "ltr" });
    expect(langAttributes(LANGUAGES.en)).toEqual({ lang: "en", dir: "ltr" });
  });

  /**
   * Requirement C5 asks that another language be a registry entry rather than a schema change.
   * Neither shipped language is right-to-left, so the mechanism is proven against a hand-built
   * record instead of by shipping a language nobody asked for: if this passes, adding Urdu is
   * one entry in `LANGUAGES`.
   */
  it("flips direction for a right-to-left record", () => {
    const rtl: LanguageCore = {
      code: "en",
      htmlLang: "ur-PK",
      speechLang: "ur-PK",
      englishName: "Urdu",
      nativeName: "اردو",
      dir: "rtl",
      script: "Latn",
      sentenceEnd: "۔.!?",
    };
    expect(langAttributes(rtl)).toEqual({ lang: "ur-PK", dir: "rtl" });
  });
});
