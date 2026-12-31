import { LessonStepSchema, PlanHeaderSchema } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { OpenerOutputSchema } from "../../../services/teacher/opener";
import { StepRetryOutputSchema } from "../../../services/teacher/plannerReask";
import { ReducedPlanOutputSchema } from "../../../services/teacher/reducedPlan";
import { ModerationVerdictSchema, TutorAnswerSchema } from "../../../services/teacher/schemas";
import type { ModelTier, StructuredRequest, TextRequest } from "../base";
import {
  CANNED_PLAN_NDJSON,
  UnknownFakeSchemaError,
  cannedStructured,
  cannedText,
} from "./cannedTeacher";
import { FakeLlmProvider } from "./provider";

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

describe("cannedStructured", () => {
  it.each(CONTRACTS)("answers %s with something the schema accepts", (schemaName, schema) => {
    const parsed = schema.safeParse(cannedStructured(requestFor(schemaName, schema)));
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
