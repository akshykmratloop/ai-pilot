import { describe, expect, it } from "vitest";
import { OpenerOutputSchema } from "../../services/teacher/opener";
import { withBudgetGuard } from "./budgetGuard";
import { CANNED_LESSONS } from "./fake/cannedLesson";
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

/**
 * The WIRING, which the responders' own unit tests cannot reach.
 *
 * `cannedText` and `cannedStructured` are tested as pure functions of `(request, lang)`, so they
 * stay green whether or not anything actually passes them a language. The mistake that would hide
 * there is specific: wire the text responder, forget the structured one, and the opener — a
 * `generateStructured` call — answers English inside a Hindi lesson, which makes "the step already
 * taught was left alone" pass because both sides are English. That is the exact vacuous pass this
 * language axis exists to prevent, so both paths are asserted here, through the real registry.
 */
describe("the fake provider's language wiring", () => {
  const planner = { tier: "planner", system: "s", prompt: "p", maxTokens: 10 } as const;
  const opener = {
    tier: "opener",
    system: "s",
    prompt: "p",
    maxTokens: 10,
    schema: OpenerOutputSchema,
    schemaName: "lesson_opener",
    schemaDescription: "the opener's step",
  } as const;

  const devanagari = /\p{Script=Devanagari}/u;

  it("feeds the resolved language to BOTH responders", async () => {
    const provider = createLlmProvider("fake", {}, { languageOf: () => "hi" });

    const step = await provider.generateStructured(opener);
    expect(devanagari.test(step.title)).toBe(true);

    let streamed = "";
    for await (const delta of provider.stream(planner)) streamed += delta;
    expect(streamed).toBe(CANNED_LESSONS.hi.planNdjson);
  });

  it("answers English when no resolver is supplied, which is what the bench measures", async () => {
    const provider = createLlmProvider("fake", {});

    const step = await provider.generateStructured(opener);
    expect(devanagari.test(step.title)).toBe(false);

    let streamed = "";
    for await (const delta of provider.stream(planner)) streamed += delta;
    expect(streamed).toBe(CANNED_LESSONS.en.planNdjson);
  });
});
