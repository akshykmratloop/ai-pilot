import { STYLE_CATALOG, STYLE_IDS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { openerPrompt } from "./opener";
import { plannerPrompt, replanPrompt } from "./planner";

const TOPIC = "Photosynthesis";
const auto = {
  planner: () => plannerPrompt(TOPIC, "primary", "en", "auto"),
  opener: () => openerPrompt(TOPIC, "primary", "en", "auto"),
  replan: () => replanPrompt(TOPIC, "primary", "en", ["Step one"], 1, 3, "auto"),
};
const named = {
  planner: () => plannerPrompt(TOPIC, "primary", "en", "whiteboard"),
  opener: () => openerPrompt(TOPIC, "primary", "en", "whiteboard"),
  replan: () => replanPrompt(TOPIC, "primary", "en", ["Step one"], 1, 3, "whiteboard"),
};

/**
 * The opener is in this list on purpose, and it is the reason the list exists.
 *
 * `LessonStepSchema.style` is `.catch()`, and zod emits a caught field as REQUIRED with a
 * default in `toJSONSchema` — "catch is a recovery mechanism, not a presence statement". So the
 * opener's structured tool schema asks for a style whether or not we help it. Step 0 is the
 * first picture a student ever sees; without these hints it would be chosen from a bare
 * 35-value enum.
 */
describe("the style catalog reaches every tier that writes a step", () => {
  for (const [tier, build] of Object.entries(auto)) {
    it(`gives ${tier} all 35 ids when the choice is auto`, () => {
      const prompt = build();
      for (const id of STYLE_IDS) expect(prompt, `${tier} is missing ${id}`).toContain(id);
    });
  }

  it("does not send the catalog when the student already chose", () => {
    for (const [tier, build] of Object.entries(named)) {
      const prompt = build();
      expect(prompt, tier).toContain("whiteboard");
      // The other 34 are dead weight on a call whose latency the student feels.
      expect(prompt, tier).not.toContain("kinetic_typography");
      expect(prompt, tier).not.toContain("hybrid_storytelling");
    }
  });

  it("tells a named-style call how that style should look", () => {
    const direction = STYLE_CATALOG.whiteboard?.direction ?? "";
    expect(direction.length).toBeGreaterThan(0);
    expect(named.planner()).toContain(direction);
  });
});

/**
 * The block is per-call text, in the user prompt, NOT in a `*_SYSTEM` constant. `shared.ts`
 * states the rule: the system prompts are the cached prefix, and this text is conditional on
 * the choice, so putting it there would fork that prefix per style.
 */
describe("the style block is per-call, not part of the cached prefix", () => {
  it("changes with the choice while the system prompt does not", async () => {
    const { PLANNER_SYSTEM } = await import("./planner");
    const { OPENER_SYSTEM } = await import("./opener");
    for (const system of [PLANNER_SYSTEM, OPENER_SYSTEM]) {
      expect(system).not.toContain("kinetic_typography");
      expect(system).not.toContain("STYLE —");
    }
    expect(auto.planner()).not.toEqual(named.planner());
  });

  it("names the field the model must fill, in both branches", () => {
    expect(auto.opener()).toContain("style field");
    expect(named.opener()).toContain("style field");
  });
});
