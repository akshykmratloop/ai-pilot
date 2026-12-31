import { z } from "zod";

/**
 * The languages Aria teaches in. Adding one is a single entry here plus its prompt block
 * and UI dictionary — nothing in the protocol is keyed to a hardcoded pair.
 */
export const LANG_CODES = ["en", "hi"] as const;
export const LangCodeSchema = z.enum(LANG_CODES);
export type LangCode = (typeof LANG_CODES)[number];

/**
 * Every field here has a consumer in the code today. That is the standing test for this
 * interface (the plan's amendment C5 states it: a field earns its place or it goes), and it is
 * why `numerals` is absent — both shipped languages would carry `latn` and nothing would read
 * it. The first language that needs Devanagari digits adds it, with the code that reads it.
 */
export interface LanguageCore {
  code: LangCode;
  /**
   * The BCP 47 tag for `<html lang>`, and nothing else.
   *
   * Explicitly NOT the tag for speech: `speechLang` is separate because the two want different
   * answers. A document is marked `en`, while a recogniser given a bare `en` falls back to a
   * browser default — so they are different fields rather than one field with two readers.
   */
  htmlLang: string;
  /**
   * The BCP 47 tag handed to speech recognition and synthesis.
   *
   * Regional on purpose, and never derived from `htmlLang`. A bare `en` is the weakest of the
   * three plausible English tags: Chrome maps it to a default and Edge's recogniser wants a full
   * locale, so one of the two target browsers behaves unspecifiedly. `en-IN` also matches who
   * this is for — Indian students on an NCERT-shaped syllabus — and pairs with `hi-IN`.
   * Confirmed by ear at the 1.19 review; changing it is this one value.
   */
  speechLang: string;
  /** How the language is named in English, for logs and English UI. */
  englishName: string;
  /** How the language names itself, for the picker — a Hindi speaker looks for हिन्दी. */
  nativeName: string;
  /**
   * Writing direction, for `<html dir>` and the sandbox document.
   *
   * Both shipped languages are `ltr`, so this changes nothing visible today. It is carried
   * because it is the one field whose absence would force a protocol *reshape* rather than a
   * registry entry: Urdu or Arabic become one line here instead of a schema change.
   */
  dir: "ltr" | "rtl";
  /**
   * The script the language is written in.
   *
   * Consumed by the Hindi purity check, which asserts that a Hindi lesson is actually in
   * Devanagari. Keyed on this rather than on `code === "hi"`, so the next Devanagari language
   * is covered by the same assertion instead of a second copy of it.
   */
  script: "Latn" | "Deva";
  /**
   * Every character that ends a sentence, as one string to test membership against.
   *
   * Hindi keeps `.!?` alongside the danda `।` because real Hindi text mixes them. The consumer
   * is the speech chunker, which breaks long narration into utterances: before this existed it
   * tested `/[.!?]/` and so could not see a danda at all, and cut Hindi mid-sentence at an
   * arbitrary character once narration passed the chunk length.
   */
  sentenceEnd: string;
}

export const LANGUAGES: Record<LangCode, LanguageCore> = {
  en: {
    code: "en",
    htmlLang: "en",
    speechLang: "en-IN",
    englishName: "English",
    nativeName: "English",
    dir: "ltr",
    script: "Latn",
    sentenceEnd: ".!?",
  },
  hi: {
    code: "hi",
    htmlLang: "hi-IN",
    speechLang: "hi-IN",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    dir: "ltr",
    script: "Deva",
    sentenceEnd: "।.!?",
  },
};

/**
 * The two `<html>` attributes a language decides, derived in one place.
 *
 * It exists as a function because its two callers cannot share code any other way: one is the
 * React tree, the other is a string of JavaScript embedded in `<head>` that runs before
 * hydration. The embedded copy is generated from `LANGUAGES`, so the two cannot drift.
 */
export function langAttributes(core: LanguageCore): { lang: string; dir: "ltr" | "rtl" } {
  return { lang: core.htmlLang, dir: core.dir };
}

/** Text that exists in every language, so a missing translation is a type error. */
export type Localized = Record<LangCode, string>;
