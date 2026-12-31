import { describe, expect, it } from "vitest";
import { withBudgetGuard } from "./budgetGuard";
import { runLlmProviderContract } from "./contract";
import { CountingLlmProvider } from "./counting";
import { ProviderUnavailableError } from "./errors";
import { FakeLlmProvider } from "./fake/provider";
import { createLlmProvider } from "./registry";

runLlmProviderContract("fake", () => new FakeLlmProvider(() => ({ answer: "hi" })));
runLlmProviderContract(
  "counting",
  () => new CountingLlmProvider(new FakeLlmProvider(() => ({ answer: "hi" }))),
);
// Armed with a ceiling high enough that the contract's three calls pass through it, so the
// suite proves the guard is a transparent decorator rather than only that it refuses.
runLlmProviderContract("budgetGuard", () =>
  withBudgetGuard(new FakeLlmProvider(() => ({ answer: "hi" })), { maxCalls: 10 }),
);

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
