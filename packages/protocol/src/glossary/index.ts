import { BIOLOGY_TERMS } from "./biology";
import { CHEMISTRY_TERMS } from "./chemistry";
import { EARTH_SPACE_TERMS } from "./earthSpace";
import { MATHS_TERMS } from "./maths";
import { PHYSICS_TERMS } from "./physics";
import { GLOSSARY_DOMAINS, type GlossaryDomain, type GlossaryEntry, type TermPair } from "./types";

export * from "./types";

/**
 * The Hindi school term for each idea a Class 6–10 lesson is likely to name (G4).
 *
 * **Provenance, stated before anything else: every term here is `model_knowledge`.** The plan
 * (§3.4, task 1.6) asked for "≈ 120 terms transcribed by the implementer from the NCERT Class
 * 6–10 Hindi science glossaries (public textbook back-matter)". That transcription did not
 * happen: network egress to the NCERT site failed in this environment, and no substitute source
 * was available that could honestly be called NCERT. The words below are the model's own
 * knowledge of Hindi school terminology, and they are plausible — which is exactly why claiming
 * a textbook source would have been the easiest lie in this task and the hardest to catch.
 *
 * What that means for the code that uses it: `lookupTerm` is a WARNING source, never a gate.
 * Ship gate AG6 ("≥ 95 % of Hindi terms match the glossary") is not claimed and cannot be until
 * a native Hindi science teacher curates this (plan §2.11, an owner decision with no date). Until
 * then the honest statement is that Hindi scientific terminology in this product is unverified —
 * not that it matches a glossary, which would only be measuring the model against itself.
 *
 * It is split per domain behind this file so a curated domain can replace one list without
 * touching the others, and so no single file approaches the 200-line limit.
 */
const TERMS_BY_DOMAIN: Record<GlossaryDomain, readonly TermPair[]> = {
  physics: PHYSICS_TERMS,
  chemistry: CHEMISTRY_TERMS,
  biology: BIOLOGY_TERMS,
  earth_space: EARTH_SPACE_TERMS,
  maths: MATHS_TERMS,
};

function entriesFor(domain: GlossaryDomain): GlossaryEntry[] {
  return TERMS_BY_DOMAIN[domain].map(([en, hi]) => ({
    en,
    hi,
    domain,
    // Per term, not per file, and not a module constant. The field exists so that one curated
    // term can sit beside a hundred uncurated ones; the uniformity today is an ASSERTION in
    // `glossary.test.ts`, not a property of the structure.
    provenance: "model_knowledge" as const,
  }));
}

export const GLOSSARY: readonly GlossaryEntry[] = GLOSSARY_DOMAINS.flatMap(entriesFor);

/** English term (lower case, trimmed) to its entry. Built once; the list never changes. */
const BY_ENGLISH = new Map(GLOSSARY.map((entry) => [entry.en, entry]));

/**
 * The glossary entry for an English term, or `undefined`.
 *
 * Matching is exact on a lower-cased, whitespace-collapsed key. No stemming and no fuzzy match:
 * a near-miss that returns the wrong Hindi term is worse than no answer at all, because the
 * caller's only use for an answer is to put it in front of a child as the correct word.
 */
export function lookupTerm(term: string): GlossaryEntry | undefined {
  return BY_ENGLISH.get(term.trim().toLowerCase().replace(/\s+/g, " "));
}

/** Every entry in one domain, for a prompt that only needs the subject at hand. */
export function termsInDomain(domain: GlossaryDomain): readonly GlossaryEntry[] {
  return GLOSSARY.filter((entry) => entry.domain === domain);
}
