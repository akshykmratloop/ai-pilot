import { z } from "zod";
import { describe, expect, it } from "vitest";
import type { ModelUsage, UsageObserver } from "./base";
import { BudgetExceededError, BudgetGuardProvider, withBudgetGuard } from "./budgetGuard";
import { UpstreamError } from "./errors";
import { FakeLlmProvider } from "./fake/provider";
import { classifyFailure } from "./retry";
import { RetryingLlmProvider } from "./retrying";
import { UnavailableLlmProvider } from "./unavailable";
import { errorCodeFor } from "../../services/errorMapping";

const TEXT = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 10 };
const STRUCTURED = {
  ...TEXT,
  tier: "planner" as const,
  schema: z.object({ ok: z.boolean() }),
  schemaName: "lesson_plan",
  schemaDescription: "d",
};

const ok = () => new FakeLlmProvider(() => ({ ok: true }));

describe("BudgetGuardProvider.stream", () => {
  const drain = async (stream: AsyncIterable<string>) => {
    for await (const delta of stream) void delta;
  };

  it("charges a stream once, however many deltas it carries", async () => {
    const provider = new BudgetGuardProvider(new FakeLlmProvider(undefined, () => "a b c"), {
      maxCalls: 1,
    });

    // Asserted through behaviour rather than a getter, so the class gains no public surface
    // that exists only for a test. A ceiling of 1 pins the charge from both sides: a
    // per-delta charge would blow it inside this first stream...
    await expect(drain(provider.stream(TEXT))).resolves.toBeUndefined();
    // ...and charging nothing would leave the next call allowed.
    await expect(provider.generateText(TEXT)).rejects.toThrow(BudgetExceededError);
  });

  it("refuses on the first next() once the ceiling is spent, not at the call site", async () => {
    const provider = new BudgetGuardProvider(ok(), { maxCalls: 1 });
    await provider.generateText(TEXT);

    // Calling stream() must not throw synchronously: callers catch one way, not two.
    const stream = provider.stream(TEXT);
    await expect(drain(stream)).rejects.toThrow(BudgetExceededError);
  });
});

describe("BudgetGuardProvider", () => {
  it("passes a call straight through while there is budget left", async () => {
    const guard = new BudgetGuardProvider(ok(), { maxCalls: 2 });
    await expect(guard.generateText(TEXT)).resolves.toContain("<svg");
    expect(guard.name).toBe("fake");
    expect(guard.isAvailable()).toBe(true);
  });

  it("allows exactly maxCalls and refuses the next one", async () => {
    const guard = new BudgetGuardProvider(ok(), { maxCalls: 2 });
    await guard.generateText(TEXT);
    await guard.generateText(TEXT);
    await expect(guard.generateText(TEXT)).rejects.toBeInstanceOf(BudgetExceededError);
  });

  // One ledger, or a run spends its ceiling twice over.
  it("shares one ledger between text and structured calls", async () => {
    const guard = new BudgetGuardProvider(ok(), { maxCalls: 2 });
    await guard.generateText(TEXT);
    await guard.generateStructured(STRUCTURED);
    await expect(guard.generateStructured(STRUCTURED)).rejects.toBeInstanceOf(BudgetExceededError);
  });

  // A call that failed upstream was still a request somebody paid for.
  it("charges a failed call and never refunds it", async () => {
    const dead = new FakeLlmProvider(() => {
      throw new UpstreamError("fake", "boom");
    });
    const guard = new BudgetGuardProvider(dead, { maxCalls: 1 });
    await expect(guard.generateStructured(STRUCTURED)).rejects.toBeInstanceOf(UpstreamError);
    await expect(guard.generateStructured(STRUCTURED)).rejects.toBeInstanceOf(BudgetExceededError);
  });

  it("reports what was spent on the error itself", async () => {
    const guard = new BudgetGuardProvider(ok(), { maxCalls: 1 });
    await guard.generateText(TEXT);
    await expect(guard.generateText(TEXT)).rejects.toMatchObject({
      ledger: { calls: 1, maxCalls: 1 },
      provider: "fake",
      code: "budget_exceeded",
    });
  });

  // The retry policy must not grind against a ceiling it can never get past, and the
  // client must still receive a code it understands. Both come from extending LlmError.
  it("is permanent to the retry classifier and upstream_error to the client", () => {
    const error = new BudgetExceededError("fake", { calls: 3, maxCalls: 3 });
    expect(classifyFailure(error)).toBe("permanent");
    expect(errorCodeFor(error)).toBe("upstream_error");
  });

  it("refuses once under the retry policy instead of burning the ceiling on retries", async () => {
    const guard = new BudgetGuardProvider(ok(), { maxCalls: 1 });
    const provider = new RetryingLlmProvider(guard, { attempts: 2, baseDelayMs: 0 });
    await provider.generateStructured(STRUCTURED);
    await expect(provider.generateStructured(STRUCTURED)).rejects.toBeInstanceOf(
      BudgetExceededError,
    );
  });

  // A missing key rejects before any network. Charging it would burn the ceiling on calls
  // that spend nothing and then report a budget problem to an operator whose real problem
  // is the key — the wrong diagnosis for exactly the person this guard serves.
  it("never charges an unavailable provider, and keeps its diagnosis", async () => {
    const guard = new BudgetGuardProvider(new UnavailableLlmProvider("anthropic", "no key"), {
      maxCalls: 1,
    });
    for (let i = 0; i < 3; i += 1) {
      await expect(guard.generateText(TEXT)).rejects.toMatchObject({
        code: "provider_unavailable",
      });
    }
  });

  // Neither critique specified this, and it is how the harness loses its own data: the
  // metering decorator hands `observe` down to the vendor, so a decorator in between that
  // dropped it would cost every usage report with nothing failing to say so.
  it("forwards the usage observer so metering can sit below it", async () => {
    const seen: ModelUsage[] = [];
    const observer: UsageObserver = (usage) => void seen.push(usage);
    const fake = new FakeLlmProvider(
      () => ({ ok: true }),
      () => "x",
      true,
      () => ({ inputTokens: 11, outputTokens: 22 }),
    );
    await new BudgetGuardProvider(fake, { maxCalls: 1 }).generateText(TEXT, observer);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ inputTokens: 11, outputTokens: 22 });
  });
});

describe("withBudgetGuard", () => {
  // Unarmed must be invisible, not permissive: no decorator is built at all.
  it("returns the provider untouched when no limits are given", () => {
    const inner = ok();
    expect(withBudgetGuard(inner)).toBe(inner);
  });

  it("wraps when a ceiling is given", async () => {
    const guarded = withBudgetGuard(ok(), { maxCalls: 1 });
    expect(guarded).not.toBeInstanceOf(FakeLlmProvider);
    await guarded.generateText(TEXT);
    await expect(guarded.generateText(TEXT)).rejects.toBeInstanceOf(BudgetExceededError);
  });
});
