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
import { scenePrompt } from "./scene";
import { BOARD_LANGUAGE_GUIDE, LANGUAGE_GUIDE } from "./shared";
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

/**
 * The builders that carry the BOARD guide instead, because they write no narration.
 *
 * Listed separately rather than folded in, because they must contain `BOARD_LANGUAGE_GUIDE` and
 * must NOT contain `LANGUAGE_GUIDE` — the whole point of the second map is that a scene call does
 * not pay for the spoken-form rules. Both halves are asserted below: carrying the wrong one is as
 * much a defect as carrying neither, and carrying neither is what made the fake answer English to a
 * Hindi class until `scene.spec.ts` caught it in the browser.
 */
const BOARD_BUILDERS: ReadonlyArray<readonly [string, (lang: LangCode) => string]> = [
  ["scenePrompt", (lang) => scenePrompt("Photosynthesis", "primary", lang, step)],
];

describe("the language block reaches every tier", () => {
  it.each(BUILDERS)("%s carries the guide for every language", (_name, build) => {
    for (const lang of LANG_CODES) {
      expect(build(lang)).toContain(LANGUAGE_GUIDE[lang]);
    }
  });

  it.each(BOARD_BUILDERS)("%s carries the board guide for every language", (_name, build) => {
    for (const lang of LANG_CODES) {
      expect(build(lang)).toContain(BOARD_LANGUAGE_GUIDE[lang]);
      expect(build(lang)).not.toContain(LANGUAGE_GUIDE[lang]);
    }
  });

  it.each(BOARD_BUILDERS)(
    "%s says something different in Hindi than in English",
    (_name, build) => {
      expect(build("hi")).not.toBe(build("en"));
    },
  );

  /**
   * The contract `main.ts:40` actually depends on: EVERY language-aware builder carries a marker
   * that resolver can find. Asserted over both lists at once, so a third kind of builder added
   * later cannot pass by being in neither.
   */
  it.each([...BUILDERS, ...BOARD_BUILDERS])("%s is resolvable by the fake", (_name, build) => {
    for (const lang of LANG_CODES) {
      const prompt = build(lang);
      const found = LANG_CODES.filter(
        (code) =>
          prompt.includes(LANGUAGE_GUIDE[code]) || prompt.includes(BOARD_LANGUAGE_GUIDE[code]),
      );
      expect(found).toEqual([lang]);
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
