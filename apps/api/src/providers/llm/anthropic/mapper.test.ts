import { describe, expect, it } from "vitest";
import { z } from "zod";
import { loadAnthropicConfig } from "./config";
import { buildStructuredParams, extractText, extractToolInput } from "./mapper";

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

describe("loadAnthropicConfig", () => {
  it("reads tier models and treats a missing key as absent", () => {
    const config = loadAnthropicConfig({
      PLANNER_MODEL: "plan-x",
      VISUAL_MODEL: "visual-x",
      TUTOR_MODEL: "tutor-x",
    });
    expect(config.apiKey).toBeUndefined();
    expect(config.models).toEqual({ planner: "plan-x", visual: "visual-x", tutor: "tutor-x" });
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
