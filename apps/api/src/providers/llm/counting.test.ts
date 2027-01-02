import { z } from "zod";
import { describe, expect, it } from "vitest";
import type { ModelUsage, UsageObserver } from "./base";
import { CountingLlmProvider } from "./counting";
import { UpstreamError } from "./errors";
import { FakeLlmProvider } from "./fake/provider";
import { RetryingLlmProvider } from "./retrying";

const TEXT = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 10 };
const STRUCTURED = {
  ...TEXT,
  tier: "planner" as const,
  schema: z.object({ ok: z.boolean() }),
  schemaName: "lesson_plan",
  schemaDescription: "d",
};

describe("CountingLlmProvider.stream", () => {
  it("counts one stream as one call, not one per delta", async () => {
    const inner = new FakeLlmProvider(undefined, () => "a b c");
    const provider = new CountingLlmProvider(inner);

    for await (const delta of provider.stream({
      tier: "planner",
      system: "s",
      prompt: "p",
      maxTokens: 10,
    })) {
      void delta;
    }

    expect(provider.counts().planner).toBe(1);
  });
});

describe("CountingLlmProvider", () => {
  it("counts each tier separately and starts at zero", async () => {
    const counting = new CountingLlmProvider(new FakeLlmProvider(() => ({ ok: true })));
    expect(counting.counts()).toEqual({ planner: 0, opener: 0, visual: 0, scene: 0, tutor: 0 });

    await counting.generateText(TEXT);
    await counting.generateText({ ...TEXT, tier: "tutor" });
    await counting.generateStructured(STRUCTURED);

    expect(counting.counts()).toEqual({ planner: 1, opener: 0, visual: 1, scene: 0, tutor: 1 });
  });

  it("counts a call that failed, because it was still asked for", async () => {
    const dead = new FakeLlmProvider(() => {
      throw new UpstreamError("fake", "boom");
    });
    const counting = new CountingLlmProvider(dead);
    await expect(counting.generateStructured(STRUCTURED)).rejects.toThrow();
    expect(counting.counts().planner).toBe(1);
  });

  // The honesty limit this module must not blur: it is applied OVER the retry decorator,
  // so a retried call is one logical call here. Billable upstream requests per tier are
  // `counts[tier] + retries[tier]`, which is why the lesson record carries both.
  it("counts a retried call once, not once per attempt", async () => {
    let attempts = 0;
    const flaky = new FakeLlmProvider(() => {
      attempts += 1;
      if (attempts === 1) throw new UpstreamError("fake", "529");
      return { ok: true };
    });
    const counting = new CountingLlmProvider(
      new RetryingLlmProvider(flaky, { attempts: 1, baseDelayMs: 0 }),
    );
    await counting.generateStructured(STRUCTURED);

    expect(attempts).toBe(2);
    expect(counting.counts().planner).toBe(1);
  });

  it("hands back a copy, so a held snapshot cannot change underneath the caller", async () => {
    const counting = new CountingLlmProvider(new FakeLlmProvider());
    const before = counting.counts();
    await counting.generateText(TEXT);
    expect(before.visual).toBe(0);
    expect(counting.counts().visual).toBe(1);
  });

  it("forwards the provider's own name so a retry log never names the decorator", () => {
    const counting = new CountingLlmProvider(
      new FakeLlmProvider(
        () => ({}),
        () => "",
        false,
      ),
    );
    expect(counting.name).toBe("fake");
    expect(counting.isAvailable()).toBe(false);
  });

  it("forwards the usage observer so metering can sit below it", async () => {
    const seen: ModelUsage[] = [];
    const observer: UsageObserver = (usage) => void seen.push(usage);
    const fake = new FakeLlmProvider(
      () => ({ ok: true }),
      () => "x",
      true,
      () => ({ inputTokens: 7 }),
    );
    await new CountingLlmProvider(fake).generateText(TEXT, observer);
    expect(seen[0]).toMatchObject({ inputTokens: 7 });
  });
});
