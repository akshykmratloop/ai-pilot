import { LessonStepSchema, PlanHeaderSchema } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { OpenerOutputSchema } from "../../../services/teacher/opener";
import { StepRetryOutputSchema } from "../../../services/teacher/plannerReask";
import { ReducedPlanOutputSchema } from "../../../services/teacher/reducedPlan";
import { ModerationVerdictSchema, TutorAnswerSchema } from "../../../services/teacher/schemas";
import type { ModelTier, StructuredRequest, TextRequest } from "../base";
import { CANNED_LESSONS } from "./cannedLesson";
import { UnknownFakeSchemaError, cannedStructured, cannedText } from "./cannedTeacher";
import { FakeLlmProvider } from "./provider";

const CANNED_PLAN_NDJSON = CANNED_LESSONS.en.planNdjson;

/**
 * The share of LETTERS that are Devanagari, which is what requirement C2's purity rule measures.
 *
 * Measured over parsed lesson text, never the raw NDJSON: the wire format carries Latin JSON keys
 * and the `visualKind` value `"svg"`, so a purity check over the line would fail at about 50 % while
 * the lesson itself was perfectly Hindi. Punctuation, digits and spaces are excluded from the
 * denominator because no language owns them.
 */
function devanagariShare(text: string): number {
  const letters = [...text].filter((character) => /\p{L}/u.test(character));
  if (letters.length === 0) return 1;
  const deva = letters.filter((character) => /\p{Script=Devanagari}/u.test(character));
  return deva.length / letters.length;
}

const lessonTextOf = (ndjson: string): string =>
  ndjson
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .flatMap((line) => [line["title"], line["narration"], line["caption"], line["summary"]])
    .filter((value): value is string => typeof value === "string")
    .join(" ");

/**
 * Every canned answer is checked against the schema of the call that asks for it, by
 * `schemaName`. The first version of this module shipped steps without `index` and the
 * whole bench run died with `upstream_error`, because nothing told it which schema each
 * name belonged to. This is that missing link.
 */
const CONTRACTS = [
  ["moderation_verdict", ModerationVerdictSchema],
  ["lesson_opener", OpenerOutputSchema],
  ["lesson_step_retry", StepRetryOutputSchema],
  ["lesson_reduced_plan", ReducedPlanOutputSchema],
  ["teacher_answer", TutorAnswerSchema],
] as const;

const requestFor = (
  schemaName: string,
  schema: (typeof CONTRACTS)[number][1],
): StructuredRequest<unknown> => ({
  tier: "tutor",
  system: "s",
  prompt: "p",
  maxTokens: 100,
  schema,
  schemaName,
  schemaDescription: "what the real call asks for",
});

const textRequest = (tier: ModelTier): TextRequest => ({
  tier,
  system: "s",
  prompt: "p",
  maxTokens: 100,
});

const LANGS = ["en", "hi"] as const;

describe("cannedStructured", () => {
  /**
   * Both languages against every schema, because Hindi answers carry exactly the same schema
   * obligations. A Hindi answer that misses its schema does not fail loudly — it falls to the
   * reduced plan, which is English, and a browser test then fails for a baffling reason.
   */
  it.each(
    LANGS.flatMap((lang) => CONTRACTS.map(([name, schema]) => [lang, name, schema] as const)),
  )("answers %s %s with something the schema accepts", (lang, schemaName, schema) => {
    const parsed = schema.safeParse(cannedStructured(requestFor(schemaName, schema), lang));
    expect(parsed.error?.issues ?? []).toEqual([]);
    expect(parsed.success).toBe(true);
  });

  it("names the schema it has no answer for instead of returning an empty object", () => {
    const request = requestFor("sketch_reading", ModerationVerdictSchema);
    expect(() => cannedStructured(request)).toThrow(UnknownFakeSchemaError);
    expect(() => cannedStructured(request)).toThrow("sketch_reading");
  });
});

describe("cannedText", () => {
  it("draws a picture with no network reference of any kind", () => {
    const svg = cannedText(textRequest("visual"));
    expect(svg).toContain("<svg");
    expect(svg).not.toMatch(/https?:|\/\/|src=|href=/);
  });

  /**
   * The failure this guards against is silent: an SVG on the planner tier makes every fake
   * lesson fall to the reduced plan, and the bench then reports a number for a path the
   * product does not take.
   */
  it("answers the planner tier with NDJSON, not a picture", () => {
    expect(cannedText(textRequest("planner"))).toBe(CANNED_PLAN_NDJSON);
  });
});

describe("the canned planner stream", () => {
  const lines = CANNED_PLAN_NDJSON.split("\n");

  it("writes a header line the plan schema accepts", () => {
    expect(PlanHeaderSchema.safeParse(JSON.parse(lines[0] ?? "")).success).toBe(true);
  });

  it("writes every other line as a step the step schema accepts, numbered from 1", () => {
    const steps = lines.slice(1).map((line) => LessonStepSchema.parse(JSON.parse(line)));
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.map((step) => step.index)).toEqual([1, 2]);
  });
});

describe("the fake provider the registry builds", () => {
  it("streams the planner's lines so a fake lesson takes the real path", async () => {
    const fake = new FakeLlmProvider(cannedStructured, cannedText);
    let text = "";
    for await (const delta of fake.stream(textRequest("planner"))) text += delta;
    expect(text).toBe(CANNED_PLAN_NDJSON);
  });
});

/**
 * The Hindi set, which exists so that a mid-class language switch can be tested at all.
 *
 * With one English answer for every language, "the lesson switched" was unwritable and "the steps
 * already taught were left alone" passed because both sides were identical. A test that passes for
 * the wrong reason is worse than no test.
 */
describe("answering in the language the call asked for", () => {
  it("defaults to English when no language is given", () => {
    expect(cannedText(textRequest("planner"))).toBe(CANNED_LESSONS.en.planNdjson);
    expect(cannedText(textRequest("planner"), "en")).toBe(CANNED_LESSONS.en.planNdjson);
  });

  /**
   * Byte-identical, because `scripts/bench` measures this exact path and passes no language. A
   * change here would move a published number without anyone choosing to.
   */
  it("leaves the English bytes untouched", () => {
    expect(CANNED_LESSONS.en.planNdjson).toBe(CANNED_PLAN_NDJSON);
  });

  it("answers the planner tier in Hindi when Hindi was asked for", () => {
    expect(cannedText(textRequest("planner"), "hi")).toBe(CANNED_LESSONS.hi.planNdjson);
    expect(cannedText(textRequest("planner"), "hi")).not.toBe(CANNED_PLAN_NDJSON);
  });

  it.each(["hi"] as const)("writes %s lesson text that passes the purity rule", (lang) => {
    expect(devanagariShare(lessonTextOf(CANNED_LESSONS[lang].planNdjson))).toBeGreaterThanOrEqual(
      0.98,
    );
    const opener = CANNED_LESSONS[lang].opener as { title: string; narration: string };
    expect(devanagariShare(`${opener.title} ${opener.narration}`)).toBeGreaterThanOrEqual(0.98);
  });

  describe("the Hindi planner stream", () => {
    const lines = CANNED_LESSONS.hi.planNdjson.split("\n");

    it("writes a header line the plan schema accepts", () => {
      expect(PlanHeaderSchema.safeParse(JSON.parse(lines[0] ?? "")).success).toBe(true);
    });

    /**
     * The guard that matters most here: a Hindi line that misses `LessonStepSchema` does not fail
     * loudly, it silently becomes the English reduced plan.
     */
    it("writes every other line as a step the step schema accepts, numbered from 1", () => {
      const steps = lines.slice(1).map((line) => LessonStepSchema.parse(JSON.parse(line)));
      expect(steps.map((step) => step.index)).toEqual([1, 2]);
    });
  });
});
