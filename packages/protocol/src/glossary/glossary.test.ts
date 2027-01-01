import { describe, expect, it } from "vitest";
import {
  GLOSSARY,
  GLOSSARY_DOMAINS,
  GlossaryEntrySchema,
  lookupTerm,
  termsInDomain,
} from "./index";

/**
 * The glossary's shape, and the one claim it must keep making about itself.
 *
 * The provenance test below is the reason this file exists. The Hindi in this glossary is the
 * model's own knowledge, it reads exactly like a textbook's, and nothing in the data distinguishes
 * the two. An assertion is the only thing that keeps "unverified" from quietly becoming "NCERT"
 * the next time someone needs AG6 to pass.
 */

describe("the glossary's provenance", () => {
  /**
   * Plan §3.4 asked for terms transcribed from the NCERT Class 6–10 Hindi science glossaries.
   * Network egress to NCERT failed in this environment, so that transcription did not happen and
   * no term may claim it. The day a term is genuinely sourced, THIS test is what has to change —
   * which is the point of writing it as an equality rather than a minimum.
   */
  it("claims model knowledge for every term, because that is all that is true of it", () => {
    const sources = new Set(GLOSSARY.map((entry) => entry.provenance));
    expect([...sources]).toEqual(["model_knowledge"]);
  });

  it("parses as the schema says, entry by entry", () => {
    for (const entry of GLOSSARY) {
      expect(GlossaryEntrySchema.safeParse(entry).success).toBe(true);
    }
  });
});

describe("coverage", () => {
  it("is about the size the plan asked for", () => {
    // §3.4's figure is "≈ 120 terms". A range, not an exact count: the number is a measure of
    // usefulness, and pinning it exactly would make adding one term a test failure.
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(120);
    expect(GLOSSARY.length).toBeLessThan(200);
  });

  it("covers every golden-set domain", () => {
    for (const domain of GLOSSARY_DOMAINS) {
      expect(termsInDomain(domain).length).toBeGreaterThanOrEqual(20);
    }
  });

  /**
   * A duplicate English key makes `lookupTerm` return whichever entry was built first, silently.
   * `cell` in biology and a spreadsheet cell is the shape of the problem; one domain per term is
   * the rule that avoids it.
   */
  it("names each English term exactly once", () => {
    const seen = new Map<string, string[]>();
    for (const entry of GLOSSARY) {
      seen.set(entry.en, [...(seen.get(entry.en) ?? []), entry.domain]);
    }
    const duplicated = [...seen].filter(([, domains]) => domains.length > 1);
    expect(duplicated).toEqual([]);
  });

  it("writes every Hindi term in Devanagari and no English term in it", () => {
    for (const entry of GLOSSARY) {
      expect(entry.hi).toMatch(/[ऀ-ॿ]/);
      expect(entry.en).not.toMatch(/[ऀ-ॿ]/);
      // A "translation" identical to its English is a missing translation wearing a disguise.
      expect(entry.hi).not.toBe(entry.en);
    }
  });

  it("keeps English keys lower case, which is what lookup assumes", () => {
    for (const entry of GLOSSARY) {
      expect(entry.en).toBe(entry.en.toLowerCase());
    }
  });
});

describe("lookupTerm", () => {
  it("finds a term however the caller cased or spaced it", () => {
    expect(lookupTerm("photosynthesis")?.hi).toBe("प्रकाश संश्लेषण");
    expect(lookupTerm("  Photosynthesis ")?.hi).toBe("प्रकाश संश्लेषण");
    expect(lookupTerm("KINETIC   ENERGY")?.hi).toBe("गतिज ऊर्जा");
  });

  /**
   * No stemming, no fuzzy match, and that is deliberate. The caller's only use for an answer is
   * to put it in front of a child as the correct word, so a near-miss is worse than silence.
   */
  it("says nothing rather than guessing", () => {
    expect(lookupTerm("photosynthesise")).toBeUndefined();
    expect(lookupTerm("photosynth")).toBeUndefined();
    expect(lookupTerm("")).toBeUndefined();
  });

  it("reports the domain a term belongs to", () => {
    expect(lookupTerm("cell")?.domain).toBe("biology");
    expect(lookupTerm("volume")?.domain).toBe("maths");
    expect(lookupTerm("wavelength")?.domain).toBe("physics");
  });
});
