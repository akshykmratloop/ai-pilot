import { PACING, PACING_KEYS, type LangCode, type LessonPlan, type Level } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { openerPrompt, OPENER_SYSTEM } from "./opener";
import {
  PLANNER_SYSTEM,
  REDUCED_SYSTEM,
  REPLAN_SYSTEM,
  plannerPrompt,
  plannerReducedPrompt,
  replanPrompt,
} from "./planner";
import { paceBlock } from "./shared";
import { TUTOR_SYSTEM, tutorPrompt } from "./tutor";

/**
 * Every tier is told how much to say for THIS class (requirements D2, D3).
 *
 * Until `paceBlock` existed the caps were literals inside the cached system prompts — "2 to 5
 * sentences, about 25 to 80 words" handed to a four-year-old and to a sixth-former alike, and
 * "2 to 6 spoken sentences" for every answer. That is precisely what D3 forbids, so these tests
 * pin both halves: the block says the table's numbers, and the superseded literals are gone.
 */

const plan = (): LessonPlan => ({
  lessonId: "11111111-2222-4333-8444-555555555555",
  topic: "Photosynthesis",
  title: "How a leaf makes food",
  summary: "Sunlight, water and air become sugar.",
  steps: [
    {
      index: 0,
      title: "Sunlight",
      narration: "A leaf catches sunlight.",
      caption: "Sunlight becomes food",
      visualBrief: "A leaf with arrows",
      visualKind: "svg",
      style: "flat_vector",
      labels: [],
    },
  ],
});

/** Every builder that states a narration budget, and how it is asked for one. */
const BUILDERS: ReadonlyArray<readonly [string, (level: Level, lang: LangCode) => string]> = [
  ["plannerPrompt", (level, lang) => plannerPrompt("Photosynthesis", level, lang, "auto")],
  [
    "plannerReducedPrompt",
    (level, lang) => plannerReducedPrompt("Photosynthesis", level, lang, "Look.", "Leaf", "auto"),
  ],
  [
    "replanPrompt",
    (level, lang) => replanPrompt("Photosynthesis", level, lang, ["Sunlight"], 1, 2, "auto"),
  ],
  ["openerPrompt", (level, lang) => openerPrompt("Photosynthesis", level, lang, "auto")],
];

/** The four cached system prompts that point at "the NARRATION LENGTH budget below". */
const SYSTEMS: ReadonlyArray<readonly [string, string]> = [
  ["PLANNER_SYSTEM", PLANNER_SYSTEM],
  ["REDUCED_SYSTEM", REDUCED_SYSTEM],
  ["REPLAN_SYSTEM", REPLAN_SYSTEM],
  ["OPENER_SYSTEM", OPENER_SYSTEM],
  ["TUTOR_SYSTEM", TUTOR_SYSTEM],
];

describe("paceBlock", () => {
  it("states the table's own numbers, for every level and language", () => {
    for (const [level, lang] of PACING_KEYS) {
      const caps = PACING[level][lang];
      const block = paceBlock(level, lang);

      expect(block).toContain(`${caps.sentenceCap} sentences at most`);
      expect(block).toContain(`never more than ${caps.hardCap}`);
      expect(block).toContain(`about ${caps.stepWords[0]} to ${caps.stepWords[1]} words`);
      expect(block).toContain(`at most ${caps.newTerms} new term`);
    }
  });

  it("asks a six-year-old and a sixth-former for different amounts", () => {
    expect(paceBlock("early", "en")).not.toBe(paceBlock("senior", "en"));
  });

  /** Hindi carries its own word budget because Hindi says the same idea in fewer, longer words. */
  it("asks for a different amount in Hindi than in English at the same level", () => {
    expect(paceBlock("primary", "hi")).not.toBe(paceBlock("primary", "en"));
  });

  it("writes 'term' singular at early and 'terms' plural above it", () => {
    expect(paceBlock("early", "en")).toContain("at most 1 new term here");
    expect(paceBlock("senior", "en")).toContain("at most 4 new terms here");
  });

  /**
   * The tutor speaks at the same pace but writes no steps. Told "each step's narration" it answers
   * a raised hand with a lesson plan, so the noun changes while the numbers do not.
   */
  it("names the unit the tier actually writes", () => {
    const step = paceBlock("primary", "en");
    const answer = paceBlock("primary", "en", "answer");

    expect(step).toContain("Each step's narration is");
    expect(step).toContain("One idea per step.");
    expect(answer).toContain("Your spoken answer is");
    expect(answer).toContain("answer what was asked, and stop.");
    expect(answer).not.toContain("Each step's narration");
  });

  it("gives the answer unit the same numbers as the step unit", () => {
    const caps = PACING.middle.hi;
    expect(paceBlock("middle", "hi", "answer")).toContain(
      `${caps.sentenceCap} sentences at most, never more than ${caps.hardCap}`,
    );
  });
});

describe("the per-call prompts carry the budget", () => {
  it.each(BUILDERS)("%s states the level's caps", (_name, build) => {
    for (const [level, lang] of PACING_KEYS) {
      expect(build(level, lang)).toContain(paceBlock(level, lang));
    }
  });

  it("tutorPrompt states the answer budget, not the step budget", () => {
    const prompt = tutorPrompt(plan(), "early", "en", 0, "Why is it green?", [], false);
    expect(prompt).toContain(paceBlock("early", "en", "answer"));
    expect(prompt).not.toContain("Each step's narration");
  });

  /**
   * The system prompts are the cached prefix. A cap that varies by level and language cannot live
   * in one without forking the cache per level per language — the reason the block is per-call.
   */
  it.each(SYSTEMS)("%s holds no cap of its own", (_name, system) => {
    expect(system).toContain("NARRATION LENGTH budget below");
    expect(system).not.toMatch(/\d+ to \d+ (?:spoken )?sentences/);
    expect(system).not.toMatch(/about \d+ to \d+ words/);
  });

  /** The exact strings that were there before, named so a revert cannot pass silently. */
  it.each(SYSTEMS)("%s no longer carries the superseded level-blind literals", (_name, system) => {
    expect(system).not.toContain("2 to 5 sentences");
    expect(system).not.toContain("2 to 4 sentences");
    expect(system).not.toContain("2 to 6 spoken sentences");
    expect(system).not.toContain("25 to 80 words");
    expect(system).not.toContain("30 to 110 words");
  });
});
