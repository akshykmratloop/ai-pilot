import type { LangCode, LessonStep } from "@aipilot/protocol";
import { LANG_CODES } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { moderationPrompt } from "./moderation";
import { openerPrompt } from "./opener";
import {
  plannerLengthRetryPrompt,
  plannerPrompt,
  plannerReducedPrompt,
  replanPrompt,
} from "./planner";
import { LANGUAGE_GUIDE } from "./shared";
import { tutorPrompt } from "./tutor";
import { runtimeErrorPrompt, visualPrompt } from "./visual";

const step: LessonStep = {
  index: 0,
  title: "How a leaf eats",
  narration: "A leaf catches sunlight.",
  caption: "Light becomes food",
  visualBrief: "A leaf with arrows",
  visualKind: "svg",
  style: "flat_vector",
  labels: [],
};

const plan = {
  lessonId: "11111111-2222-4333-8444-555555555555",
  topic: "Photosynthesis",
  title: "How plants make food",
  summary: "Plants turn light into sugar.",
  steps: [step, { ...step, index: 1 }],
};

/** Every builder that takes a language, so none can be threaded and then forgotten. */
const BUILDERS: ReadonlyArray<readonly [string, (lang: LangCode) => string]> = [
  ["plannerPrompt", (lang) => plannerPrompt("Photosynthesis", "primary", lang, "auto")],
  ["openerPrompt", (lang) => openerPrompt("Photosynthesis", "primary", lang, "auto")],
  ["moderationPrompt", (lang) => moderationPrompt("topic", "Photosynthesis", "primary", lang)],
  ["visualPrompt", (lang) => visualPrompt("Photosynthesis", "primary", lang, step)],
  [
    "runtimeErrorPrompt",
    (lang) => runtimeErrorPrompt("Photosynthesis", "primary", lang, step, "x"),
  ],
  ["tutorPrompt", (lang) => tutorPrompt(plan, "primary", lang, 0, "Why green?", [], false)],
  /*
   * The three planner variants, added because the fake provider now resolves a lesson's language by
   * finding this very guide in the prompt. `replanPrompt` is the one the mid-class switch sends, so
   * an unguarded builder there would make the fake answer English to a Hindi switch — and the
   * browser test for it would fail with no hint as to why.
   */
  [
    "plannerReducedPrompt",
    (lang) => plannerReducedPrompt("Photosynthesis", "primary", lang, "A leaf", "Leaves", "auto"),
  ],
  [
    "replanPrompt",
    (lang) => replanPrompt("Photosynthesis", "primary", lang, ["Sunlight"], 1, 2, "auto"),
  ],
  [
    "plannerLengthRetryPrompt",
    (lang) => plannerLengthRetryPrompt("Photosynthesis", "primary", lang, ["narration"]),
  ],
];

describe("the language block reaches every tier", () => {
  it.each(BUILDERS)("%s carries the guide for every language", (_name, build) => {
    for (const lang of LANG_CODES) {
      expect(build(lang)).toContain(LANGUAGE_GUIDE[lang]);
    }
  });

  /**
   * The point of threading it rather than hardcoding Hindi anywhere: asking for Hindi has to
   * change the prompt, or the field is decorative.
   */
  it.each(BUILDERS)("%s says something different in Hindi than in English", (_name, build) => {
    expect(build("hi")).not.toBe(build("en"));
  });
});

describe("LANGUAGE_GUIDE", () => {
  /**
   * Requirement C2's spoken-form rule (d), asserted on the instruction rather than on model
   * output: the Hindi block must actually forbid the characters a TTS engine mispronounces,
   * and must name the Indian number words, because a Hindi lesson that says "fifty thousand"
   * in Latin digits is what this rule exists to prevent.
   */
  it("tells Hindi to spell numbers and keep symbols off the spoken line", () => {
    const hi = LANGUAGE_GUIDE.hi;
    expect(hi).toContain("लाख");
    expect(hi).toContain("करोड़");
    expect(hi).toContain("प्रतिशत");
    // The prohibition itself, so a future edit cannot quietly drop it.
    expect(hi).toMatch(/No digit/);
    for (const symbol of ["%", "°", "≤", "≥", "²", "³"]) {
      expect(hi).toContain(symbol);
    }
  });

  it("tells Hindi to use the danda and the two address forms", () => {
    expect(LANGUAGE_GUIDE.hi).toContain("।");
    expect(LANGUAGE_GUIDE.hi).toContain("तुम");
    expect(LANGUAGE_GUIDE.hi).toContain("आप");
  });

  it("is written in Devanagari for Hindi and not for English", () => {
    expect(LANGUAGE_GUIDE.hi).toMatch(/[ऀ-ॿ]/);
    expect(LANGUAGE_GUIDE.en).not.toMatch(/[ऀ-ॿ]/);
  });
});
