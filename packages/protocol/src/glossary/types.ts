import { z } from "zod";
import { LangCodeSchema } from "../language";

/**
 * Where a term's Hindi came from. The honest part of the glossary.
 *
 * `model_knowledge` means exactly what it says: the Hindi was written from the model's own
 * knowledge of Hindi school terminology and has been verified by nobody. It is the provenance of
 * EVERY term shipped today, and the test beside this file asserts that rather than letting it be
 * assumed — so the day a curated term lands, the assertion is what has to change.
 *
 * `ncert_textbook` exists because it is what the plan asked for and what this seed was supposed
 * to be: §3.4 specifies "≈ 120 terms transcribed by the implementer from the NCERT Class 6–10
 * Hindi science glossaries (public textbook back-matter)". That transcription did not happen —
 * network egress to the NCERT site failed in this environment — and no term here may claim it.
 * Marking the glossary `ncert_textbook` anyway would have been the easiest lie in this task and
 * the hardest to detect later, because the words themselves are plausible.
 *
 * `teacher_reviewed` is for the native Hindi science teacher's curation (plan §2.11, task 2.11),
 * which is an owner decision with no date yet.
 */
export const PROVENANCE = ["model_knowledge", "ncert_textbook", "teacher_reviewed"] as const;
export const ProvenanceSchema = z.enum(PROVENANCE);
export type Provenance = z.infer<typeof ProvenanceSchema>;

/**
 * The school subjects the golden set covers (plan §7), which is what decides the file split.
 *
 * A term belongs to exactly one domain, so a lookup can say "this is the biology term" when two
 * subjects use the same English word differently — `cell` in biology and in a spreadsheet, or
 * `volume` in maths and in sound.
 */
export const GLOSSARY_DOMAINS = [
  "physics",
  "chemistry",
  "biology",
  "earth_space",
  "maths",
] as const;
export const GlossaryDomainSchema = z.enum(GLOSSARY_DOMAINS);
export type GlossaryDomain = z.infer<typeof GlossaryDomainSchema>;

export const GlossaryEntrySchema = z.object({
  /** The English term, lower case, as a lesson would write it. Unique across every domain. */
  en: z.string().min(2).max(40),
  /** The Hindi term, in Devanagari. */
  hi: z.string().min(1).max(60),
  domain: GlossaryDomainSchema,
  provenance: ProvenanceSchema,
});
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;

/** What a domain file holds: the pairs, with the domain and provenance added by `index.ts`. */
export type TermPair = readonly [en: string, hi: string];

/** The languages a glossary lookup can be asked for; the registry's, not a second list. */
export type GlossaryLang = z.infer<typeof LangCodeSchema>;
