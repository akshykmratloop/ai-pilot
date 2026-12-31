import { z } from "zod";

/**
 * The languages Aria teaches in. Adding one is a single entry here plus its prompt block
 * and UI dictionary — nothing in the protocol is keyed to a hardcoded pair.
 */
export const LANG_CODES = ["en", "hi"] as const;
export const LangCodeSchema = z.enum(LANG_CODES);
export type LangCode = (typeof LANG_CODES)[number];

/**
 * Only fields something consumes today. `dir`, `numerals` and `sentenceEnd` belong with the
 * code that reads them (the `<html>` attributes, board numerals and the sentence splitter)
 * and are added when that lands, because a field carried for an imagined future is just a
 * field nobody maintains.
 */
export interface LanguageCore {
  code: LangCode;
  /** The BCP 47 tag for `<html lang>` and for speech recognition and synthesis. */
  htmlLang: string;
  /** How the language is named in English, for logs and English UI. */
  englishName: string;
  /** How the language names itself, for the picker — a Hindi speaker looks for हिन्दी. */
  nativeName: string;
}

export const LANGUAGES: Record<LangCode, LanguageCore> = {
  en: { code: "en", htmlLang: "en", englishName: "English", nativeName: "English" },
  hi: { code: "hi", htmlLang: "hi-IN", englishName: "Hindi", nativeName: "हिन्दी" },
};

/** Text that exists in every language, so a missing translation is a type error. */
export type Localized = Record<LangCode, string>;
