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

    it("stream yields deltas that add up to a non-empty answer", async () => {
      const deltas: string[] = [];
      for await (const delta of make().stream({
        tier: "visual",
        system: "You draw.",
        prompt: "Draw a circle.",
        maxTokens: 100,
      })) {
        deltas.push(delta);
      }
      expect(deltas.length).toBeGreaterThan(0);
      expect(deltas.join("").length).toBeGreaterThan(0);
      // Every implementation must hand over real text, not empty deltas that look like progress.
      expect(deltas.every((delta) => delta.length > 0)).toBe(true);
    });

    it("stream refuses an already-aborted request before the first delta", async () => {
      const signal = AbortSignal.abort();
      const stream = make().stream({
        tier: "visual",
        system: "s",
        prompt: "p",
        maxTokens: 100,
        signal,
      });
      await expect(stream[Symbol.asyncIterator]().next()).rejects.toThrow();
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
