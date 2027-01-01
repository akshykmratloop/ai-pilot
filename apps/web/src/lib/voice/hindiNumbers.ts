/**
 * Hindi cardinals, for reading a number aloud instead of showing it.
 *
 * Hindi has an irregular word for every number below one hundred — there is no rule that builds
 * इकतालीस out of एक and चालीस — so the table IS the implementation, not a lookup someone could
 * replace with arithmetic. Above one hundred the structure is regular and Indian grouping
 * (हज़ार, लाख, करोड़) applies, which is why the scales below are 10^3, 10^5 and 10^7 rather than
 * the Western 10^3, 10^6, 10^9.
 *
 * PROVENANCE, stated because a wrong number is worse than a missing one: this table was
 * transcribed by the implementer from the forms NCERT Hindi textbooks use. It has NOT been
 * checked by a native reader. That check is on the 1.19 review agenda, beside the glossary's,
 * for the same reason.
 */

/**
 * 0–99, one row per decade so a reviewer can check ten at a time.
 *
 * Where Hindi has competing spellings the NCERT textbook form is used: छह not छः, पाँच not पांच.
 */
const ONES: readonly string[] = [
  "शून्य एक दो तीन चार पाँच छह सात आठ नौ",
  "दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस",
  "बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस",
  "तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस",
  "चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास",
  "पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ",
  "साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर",
  "सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी",
  "अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अठासी नवासी",
  "नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे",
].flatMap((decade) => decade.split(" "));

const HUNDRED = "सौ";
const DECIMAL_POINT = "दशमलव";
/** The textbook word for a negative value; a lesson says ऋण, not the English "minus". */
const NEGATIVE = "ऋण";

/** Largest first: the loop takes the first scale the value reaches. */
const SCALES: ReadonlyArray<readonly [number, string]> = [
  [10_000_000, "करोड़"],
  [100_000, "लाख"],
  [1_000, "हज़ार"],
];

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/** Devanagari digits to ASCII, so one parser handles text written either way. */
export function toLatinDigits(text: string): string {
  return text.replace(/[०-९]/g, (digit) => String(DEVANAGARI_DIGITS.indexOf(digit)));
}

function words(...parts: string[]): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * A non-negative whole number in Hindi words. `hindiNumber` owns the sign and the decimal part.
 *
 * Returns "" above the largest scale it can name rather than a half-read number, so a caller
 * that hits the limit keeps the digits instead of speaking something wrong.
 */
export function hindiCardinal(value: number): string {
  if (!Number.isInteger(value) || value < 0) return "";
  if (value < 100) return ONES[value] ?? "";

  for (const [factor, name] of SCALES) {
    if (value >= factor) {
      return words(hindiCardinal(Math.floor(value / factor)), name, remainder(value % factor));
    }
  }

  return words(ONES[Math.floor(value / 100)] ?? "", HUNDRED, remainder(value % 100));
}

/**
 * A zero remainder contributes nothing: एक सौ, not एक सौ शून्य.
 *
 * It cannot live inside `hindiCardinal`, because the number zero on its own IS शून्य. The
 * difference is whether the zero is the value or the tail of a larger one.
 */
function remainder(value: number): string {
  return value === 0 ? "" : hindiCardinal(value);
}

/**
 * A numeral as it appears in text — sign, grouping commas, decimal part — read aloud.
 *
 * The fractional part is read digit by digit (३.५ → तीन दशमलव पाँच), which is how a teacher
 * reads it; "पाँच दशांश" would be a different claim about the number.
 *
 * Returns the input unchanged when it cannot parse it. Speaking the digits is better than
 * speaking a guess.
 */
export function hindiNumber(raw: string): string {
  const cleaned = toLatinDigits(raw).replace(/,/g, "");
  const negative = cleaned.startsWith("-");
  const [whole = "", fraction] = cleaned.replace(/^[-+]/, "").split(".");
  const value = Number.parseInt(whole, 10);
  if (!Number.isFinite(value)) return raw;

  const spoken = hindiCardinal(value);
  if (!spoken) return raw;

  const fractionWords = fraction
    ? [DECIMAL_POINT, ...[...fraction].map((digit) => ONES[Number(digit)] ?? digit)]
    : [];
  return words(negative ? NEGATIVE : "", spoken, ...fractionWords);
}
