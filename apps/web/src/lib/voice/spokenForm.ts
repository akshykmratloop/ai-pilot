/**
 * What the synthesiser is given, as opposed to what the board shows.
 *
 * The rule (plan §3.4, spoken-form rule (c)) is that for a Hindi lesson no digit, unit symbol,
 * percentage, degree sign or inequality reaches the TTS string: they become the words a teacher
 * would say. The prompt asks the model for this too — rules (a) and (b) — and this is the client
 * fallback for when it does not comply, which is also the only part that can be tested without
 * spending money.
 *
 * Measured reason it exists: the Kalpana probe showed the engine's own reading of a digit differs
 * from the spelled Hindi form, so leaving "340" to the voice is not equivalent to writing
 * तीन सौ चालीस.
 *
 * DEVIATION from §3.4's "word-count-preserving" clause, stated rather than quietly dropped. That
 * clause cannot hold together with the rest of the same sentence: "340" spoken correctly IS three
 * words where the source had one, so any transform that spells numerals changes the count. The
 * alignment problem it was protecting is real — task 1.10's Tier-A/B captions need to map a word
 * boundary in the spoken string back to a word in the caption — but the fix is a source-word
 * index built where the caption tiers are, with a consumer. Building it here would ship an array
 * nothing reads. `spokenForm.test.ts` pins the count CHANGE so 1.10 starts from the fact rather
 * than the assumption.
 */

import { LANG_CODES, type LangCode } from "@aipilot/protocol";
import { hindiNumber, toLatinDigits } from "./hindiNumbers";
import { cleanForSpeech } from "./speechClean";

/**
 * Units, longest match first — `cm²` before `cm`, `km/h` before `km`, `m/s` before `m` — because
 * the alternation is tried in order and a short match would strand the rest.
 *
 * Hindi puts वर्ग and घन BEFORE the unit, so cm² is वर्ग सेंटीमीटर, not सेंटीमीटर वर्ग.
 */
const UNITS: ReadonlyArray<readonly [string, string]> = [
  ["km/h", "किलोमीटर प्रति घंटा"],
  ["m/s²", "मीटर प्रति सेकंड वर्ग"],
  ["m/s", "मीटर प्रति सेकंड"],
  ["cm²", "वर्ग सेंटीमीटर"],
  ["cm³", "घन सेंटीमीटर"],
  ["km²", "वर्ग किलोमीटर"],
  ["m²", "वर्ग मीटर"],
  ["m³", "घन मीटर"],
  ["°C", "डिग्री सेल्सियस"],
  ["°F", "डिग्री फ़ारेनहाइट"],
  ["°", "डिग्री"],
  ["%", "प्रतिशत"],
  ["kg", "किलोग्राम"],
  ["mg", "मिलीग्राम"],
  ["ml", "मिलीलीटर"],
  ["mm", "मिलीमीटर"],
  ["km", "किलोमीटर"],
  ["cm", "सेंटीमीटर"],
  ["kJ", "किलोजूल"],
  ["Hz", "हर्ट्ज़"],
  ["m", "मीटर"],
  ["g", "ग्राम"],
  ["s", "सेकंड"],
  ["L", "लीटर"],
  ["N", "न्यूटन"],
  ["J", "जूल"],
  ["V", "वोल्ट"],
  ["W", "वाट"],
  ["A", "ऐम्पियर"],
];

/**
 * Symbols that carry meaning on their own, longest first for the same reason.
 *
 * The powers carry no postposition — "x वर्ग", the way it is read out in class, not "x का वर्ग",
 * because the next word decides the case ("x के वर्ग का मान") and a token substitution cannot
 * inflect it. Reading it bare is right in every position; reading it with का is wrong in most.
 *
 * The comparisons here are the FALLBACK wording, reached only when the operand swap below could
 * not parse the two sides. They keep the guarantee that no `<` survives into the utterance.
 */
const SYMBOLS: ReadonlyArray<readonly [string, string]> = [
  ["≤", "से छोटा या बराबर"],
  ["≥", "से बड़ा या बराबर"],
  ["<", "से छोटा"],
  [">", "से बड़ा"],
  ["²", "वर्ग"],
  ["³", "घन"],
  ["%", "प्रतिशत"],
  ["°", "डिग्री"],
];

/**
 * `a < b` is "a, b से छोटा" in Hindi: `से` is a postposition, so it attaches to the SECOND
 * operand and the two swap. Substituting the words in place would say "तीन से छोटा पाँच", which
 * states the comparison backwards to a listener.
 *
 * An operand here is one number or one variable letter, which is what an inequality in a school
 * lesson looks like. Anything longer (`3x + 1 < 5`) falls through to the plain wording above;
 * formulas belong on the board rather than in narration anyway (plan §3.4 rule (b)).
 */
const COMPARISON_WORDS: Readonly<Record<string, string>> = {
  "≤": "से छोटा या बराबर",
  "≥": "से बड़ा या बराबर",
  "<": "से छोटा",
  ">": "से बड़ा",
};
const COMPARISON = new RegExp(
  String.raw`([-\d.,]+|[A-Za-z])\s*([≤≥<>])\s*([-\d.,]+|[A-Za-z])`,
  "g",
);

const UNIT_WORDS = new Map(UNITS);
const NUMBER = String.raw`-?\d[\d,]*(?:\.\d+)?`;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

/**
 * A number followed by a unit, as one match.
 *
 * The unit is only recognised when it FOLLOWS a number, which is what keeps a stray Latin letter
 * in Hindi prose from becoming a unit: "m" is मीटर in "5 m" and stays "m" in "बिंदु m".
 * The lookahead stops `5 ms` from matching as `5 m` and leaving an orphan `s`.
 */
const NUMBER_WITH_UNIT = new RegExp(
  `(${NUMBER})\\s*(${UNITS.map(([unit]) => escapeRegExp(unit)).join("|")})(?![A-Za-z])`,
  "g",
);

const BARE_NUMBER = new RegExp(NUMBER, "g");

function hindiSpokenForm(text: string): string {
  let result = toLatinDigits(text);
  // Before the numerals are spelled out, while the operands are still single tokens.
  result = result.replace(
    COMPARISON,
    (_match, left: string, operator: string, right: string) =>
      `${left} ${right} ${COMPARISON_WORDS[operator] ?? operator}`,
  );
  result = result.replace(
    NUMBER_WITH_UNIT,
    (_match, value: string, unit: string) =>
      `${hindiNumber(value)} ${UNIT_WORDS.get(unit) ?? unit}`,
  );
  // After the pairs, anything left is standing alone: "x²", "a < b", "प्रतिशत के बारे में 5%".
  for (const [symbol, word] of SYMBOLS) result = result.split(symbol).join(` ${word} `);
  result = result.replace(BARE_NUMBER, hindiNumber);
  return result.replace(/\s+/g, " ").trim();
}

/**
 * One entry per language, so the compiler asks the question for the next one.
 *
 * English is identity with a reason, not by omission: an English engine reads "340" and "50%"
 * correctly already, and rewriting them would only introduce a way to get them wrong. A second
 * Devanagari language (Marathi) would NOT reuse Hindi's — the number words differ — so this is
 * keyed on the language, not on `script`.
 */
const SPOKEN_FORM: Record<LangCode, (text: string) => string> = {
  en: (text) => text,
  hi: hindiSpokenForm,
};

export function spokenForm(text: string, lang: LangCode): string {
  return SPOKEN_FORM[lang](text);
}

/** Which languages rewrite their numerals — for tests and for the 1.19 checklist. */
export const SPOKEN_FORM_LANGS = LANG_CODES.filter((code) => SPOKEN_FORM[code]("5") !== "5");

/**
 * The string handed to a synthesiser: markup removed, then written as it is to be spoken.
 *
 * Providers call this instead of composing the two themselves, so a new vendor module
 * (Cartesia, task 2.8) cannot pick up the cleaning and miss the spoken form.
 */
export function speechText(text: string, lang: LangCode): string {
  return spokenForm(cleanForSpeech(text), lang);
}
