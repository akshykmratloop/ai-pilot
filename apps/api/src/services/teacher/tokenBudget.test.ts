import { LANG_CODES } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { TOKEN_CEILINGS, tokenBudget, type TokenTier } from "./tokenBudget";

const TIERS = Object.keys(TOKEN_CEILINGS) as TokenTier[];

describe("tokenBudget", () => {
  /**
   * The ceilings this file replaced were inline literals at seven call sites. These are those
   * exact numbers, so the extraction is provably a move and not a re-tuning: if someone changes
   * a ceiling later, that is a decision with a test to update, not a silent drift.
   */
  it("keeps the ceilings the call sites used before they moved here", () => {
    expect(TOKEN_CEILINGS).toEqual({
      moderation: 200,
      opener: 600,
      plannerReask: 600,
      planner: 4000,
      reducedPlan: 600,
      tutor: 1500,
      visual: 8000,
    });
  });

  it("covers every tier in every language", () => {
    for (const lang of LANG_CODES) {
      for (const tier of TIERS) {
        expect(tokenBudget(tier, lang)).toBeGreaterThan(0);
      }
    }
  });

  /**
   * Hindi is at parity with English on purpose, until the measurement task supplies real
   * factors. This asserts the stated position rather than an aspiration: if a factor is ever
   * raised, this test is where the change has to be justified.
   */
  it("treats Hindi as English until the ratio is measured", () => {
    for (const tier of TIERS) {
      expect(tokenBudget(tier, "hi")).toBe(tokenBudget(tier, "en"));
      expect(tokenBudget(tier, "en")).toBe(TOKEN_CEILINGS[tier]);
    }
  });

  it("returns whole tokens", () => {
    for (const lang of LANG_CODES) {
      for (const tier of TIERS) {
        expect(Number.isInteger(tokenBudget(tier, lang))).toBe(true);
      }
    }
  });
});
