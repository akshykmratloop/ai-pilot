import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { LlmProvider } from "./base";

const Schema = z.object({ answer: z.string().min(1) });

/** Shared behavior every LlmProvider implementation must satisfy. */
export function runLlmProviderContract(label: string, make: () => LlmProvider) {
  describe(`LlmProvider contract: ${label}`, () => {
    it("is available and has a name", () => {
      const provider = make();
      expect(provider.isAvailable()).toBe(true);
      expect(provider.name.length).toBeGreaterThan(0);
    });

    it("generateText returns a non-empty string", async () => {
      const text = await make().generateText({
        tier: "visual",
        system: "You draw.",
        prompt: "Draw a circle.",
        maxTokens: 100,
      });
      expect(text.length).toBeGreaterThan(0);
    });

    it("generateStructured returns schema-valid data", async () => {
      const result = await make().generateStructured({
        tier: "planner",
        system: "You answer.",
        prompt: "Say hi.",
        maxTokens: 100,
        schema: Schema,
        schemaName: "answer_tool",
        schemaDescription: "Return the answer.",
      });
      expect(Schema.safeParse(result).success).toBe(true);
    });
  });
}
