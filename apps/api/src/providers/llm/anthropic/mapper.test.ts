import { describe, expect, it } from "vitest";
import { z } from "zod";
import { OpenerOutputSchema } from "../../../services/teacher/opener";
import { ModerationVerdictSchema, TutorAnswerSchema } from "../../../services/teacher/schemas";
import { loadAnthropicConfig } from "./config";
import {
  buildStructuredParams,
  buildTextParams,
  extractText,
  extractToolInput,
  reasoningParams,
} from "./mapper";

describe("anthropic mapper", () => {
  it("builds a forced-tool request with a JSON schema and no $schema key", () => {
    const params = buildStructuredParams("m", {
      tier: "planner",
      system: "sys",
      prompt: "go",
      maxTokens: 10,
      schema: z.object({ title: z.string().max(5) }),
      schemaName: "t",
      schemaDescription: "d",
    });
    const schema = params.tools?.[0] as { input_schema: Record<string, unknown> };
    expect(schema.input_schema["$schema"]).toBeUndefined();
    expect(schema.input_schema["type"]).toBe("object");
    expect(params.tool_choice).toEqual({ type: "tool", name: "t" });
  });

  it("extracts text blocks and the named tool input", () => {
    const message = {
      content: [
        { type: "text", text: "a" },
        { type: "text", text: "b" },
        { type: "tool_use", id: "1", name: "t", input: { x: 1 } },
      ],
    } as never;
    expect(extractText(message)).toBe("ab");
    expect(extractToolInput(message, "t")).toEqual({ x: 1 });
    expect(extractToolInput(message, "other")).toBeUndefined();
  });
});

describe("reasoningParams", () => {
  it("sends nothing when the caller expressed no preference", () => {
    expect(reasoningParams("claude-fable-5-2", undefined)).toEqual({});
  });

  // This is the one that buys the seconds: a picture must not be deliberated over.
  it("disables thinking outright for 'none'", () => {
    expect(reasoningParams("claude-haiku-5-5", "none")).toEqual({ thinking: { type: "disabled" } });
  });

  it.each(["low", "medium", "high"] as const)("maps '%s' to the effort knob", (effort) => {
    expect(reasoningParams("claude-fable-5-2", effort)).toEqual({ output_config: { effort } });
  });

  // Haiku 4.5 is the fallback model, and it answers 400 to any effort value.
  it("omits the effort knob on models that reject it", () => {
    expect(reasoningParams("claude-haiku-4-5-20251001", "low")).toEqual({});
  });

  it("still disables thinking on those models, which they do accept", () => {
    expect(reasoningParams("claude-haiku-4-5-20251001", "none")).toEqual({
      thinking: { type: "disabled" },
    });
  });

  it("reaches the wire through buildTextParams", () => {
    const params = buildTextParams("claude-haiku-5-5", {
      tier: "visual",
      system: "sys",
      prompt: "draw",
      maxTokens: 10,
      reasoning: "none",
    });
    expect(params.thinking).toEqual({ type: "disabled" });
  });

  it("reaches the wire through buildStructuredParams", () => {
    const params = buildStructuredParams("claude-fable-5-2", {
      tier: "planner",
      system: "sys",
      prompt: "plan",
      maxTokens: 10,
      reasoning: "low",
      schema: z.object({ title: z.string() }),
      schemaName: "t",
      schemaDescription: "d",
    });
    expect(params.output_config).toEqual({ effort: "low" });
  });
});

describe("loadAnthropicConfig", () => {
  it("reads tier models and treats a missing key as absent", () => {
    const config = loadAnthropicConfig({
      PLANNER_MODEL: "plan-x",
      OPENER_MODEL: "opener-x",
      VISUAL_MODEL: "visual-x",
      TUTOR_MODEL: "tutor-x",
    });
    expect(config.apiKey).toBeUndefined();
    expect(config.models.primary).toEqual({
      planner: "plan-x",
      opener: "opener-x",
      visual: "visual-x",
      // §3.9 gives the scene the same model as the picture; the tier is split for measurement.
      scene: "visual-x",
      tutor: "tutor-x",
    });
  });

  /**
   * The fallback map must be complete without being configured: a tier whose second model
   * is missing would only be discovered on the hop, which is the worst moment to discover it.
   */
  it("defaults every tier's fallback model to the previous generation", () => {
    const config = loadAnthropicConfig({});
    expect(config.models.fallback).toEqual({
      planner: "claude-fable-5-1",
      opener: "claude-haiku-4-5-20251001",
      visual: "claude-haiku-4-5-20251001",
      scene: "claude-haiku-4-5-20251001",
      tutor: "claude-haiku-4-5-20251001",
    });
  });

  it("takes each tier's fallback model from its own variable", () => {
    const config = loadAnthropicConfig({
      PLANNER_MODEL_FALLBACK: "plan-old",
      TUTOR_MODEL_FALLBACK: "tutor-old",
    });
    expect(config.models.fallback.planner).toBe("plan-old");
    expect(config.models.fallback.tutor).toBe("tutor-old");
    // Untouched tiers keep their defaults rather than inheriting the one that was set.
    expect(config.models.fallback.visual).toBe("claude-haiku-4-5-20251001");
  });

  // Copying .env.example verbatim leaves `ANTHROPIC_API_KEY=`, which used to abort startup
  // before the server ever listened, instead of registering the provider as unavailable.
  it.each([
    ["empty", ""],
    ["whitespace", "   "],
  ])("treats a %s key as absent rather than failing startup", (_name, value) => {
    expect(loadAnthropicConfig({ ANTHROPIC_API_KEY: value }).apiKey).toBeUndefined();
  });

  it("trims a usable key", () => {
    const key = ` ${"k".repeat(24)} `;
    expect(loadAnthropicConfig({ ANTHROPIC_API_KEY: key }).apiKey).toBe("k".repeat(24));
  });

  it("still rejects a present but malformed key", () => {
    expect(() => loadAnthropicConfig({ ANTHROPIC_API_KEY: "too-short" })).toThrow();
  });
});

/**
 * The schemas this service really sends, converted the way the provider really converts them.
 *
 * This exists because the forced-tool case above uses `z.object({ title: z.string().max(5) })`,
 * which has no transform and therefore could never catch what killed every real lesson:
 * `boundedText` (protocol `sanitize.ts:95`) applies `.transform(cleanText)`, and zod 4.6.7's
 * `toJSONSchema` throws "Transforms cannot be represented in JSON Schema" on its default
 * (output-side) conversion. Every production schema is built from `boundedText`, so every
 * structured call died — at 4 ms, with `model: null`, before a single network request.
 *
 * Nothing caught it because `.claude/rules/testing.md` puts core tests on the fake provider, and
 * the fake provider never converts a schema to JSON Schema. A hand-written schema in a mapper test
 * is not a substitute for the real ones; this suite asserts the real ones.
 */
describe("every structured schema the teacher sends", () => {
  const SCHEMAS = [
    ["moderation_verdict", ModerationVerdictSchema],
    ["lesson_opener", OpenerOutputSchema],
    ["teacher_answer", TutorAnswerSchema],
  ] as const;

  function inputSchemaFor(name: string, schema: z.ZodType): Record<string, unknown> {
    const params = buildStructuredParams("m", {
      tier: "opener",
      system: "sys",
      prompt: "go",
      maxTokens: 10,
      schema,
      schemaName: name,
      schemaDescription: "d",
    });
    return (params.tools?.[0] as { input_schema: Record<string, unknown> }).input_schema;
  }

  it.each(SCHEMAS)("converts %s to a JSON schema without throwing", (name, schema) => {
    expect(() => inputSchemaFor(name, schema)).not.toThrow();
    expect(inputSchemaFor(name, schema)["type"]).toBe("object");
  });

  /**
   * Guards the OTHER way of making the throw go away. `{ unrepresentable: "any" }` also stops the
   * error, but it emits a bounded string as `{}` — the model is then told nothing about the field
   * it must fill, which is a silent quality regression rather than a crash. So the fix is pinned by
   * asserting the constraints SURVIVE, not merely that conversion succeeds.
   */
  it("keeps the type and the length bound on a sanitized text field", () => {
    const properties = inputSchemaFor("lesson_opener", OpenerOutputSchema)["properties"] as Record<
      string,
      Record<string, unknown>
    >;
    expect(properties["narration"]?.["type"]).toBe("string");
    expect(properties["narration"]?.["maxLength"]).toBeGreaterThan(0);
  });
});
