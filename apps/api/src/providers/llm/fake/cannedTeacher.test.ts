import { PlannerOutputSchema } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { OpenerOutputSchema } from "../../../services/teacher/opener";
import { ModerationVerdictSchema, TutorAnswerSchema } from "../../../services/teacher/schemas";
import type { StructuredRequest } from "../base";
import { UnknownFakeSchemaError, cannedStructured, cannedText } from "./cannedTeacher";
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
  ["lesson_plan", PlannerOutputSchema],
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
    const svg = cannedText();
    expect(svg).toContain("<svg");
    expect(svg).not.toMatch(/https?:|\/\/|src=|href=/);
  });
});

describe("the fake provider the registry builds", () => {
  it("serves a plan the planner's schema accepts", async () => {
    const fake = new FakeLlmProvider(cannedStructured, cannedText);
    const plan = await fake.generateStructured(requestFor("lesson_plan", PlannerOutputSchema));
    expect(PlannerOutputSchema.parse(plan).steps.length).toBeGreaterThanOrEqual(2);
  });
});
