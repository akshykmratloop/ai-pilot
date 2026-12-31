import { describe, expect, it } from "vitest";
import { runLlmProviderContract } from "./contract";
import { ProviderUnavailableError } from "./errors";
import { FakeLlmProvider } from "./fake/provider";
import { createLlmProvider } from "./registry";

runLlmProviderContract("fake", () => new FakeLlmProvider(() => ({ answer: "hi" })));

describe("credential absence and registry", () => {
  it("registers as unavailable and rejects with a typed error when the key is missing", async () => {
    const provider = createLlmProvider("anthropic", {});
    expect(provider.isAvailable()).toBe(false);
    await expect(
      provider.generateText({ tier: "tutor", system: "s", prompt: "p", maxTokens: 10 }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it("builds known providers and rejects unknown names", () => {
    expect(createLlmProvider("fake", {}).name).toBe("fake");
    expect(() => createLlmProvider("nope", {})).toThrow(/Unknown LLM_PROVIDER/);
  });
});
