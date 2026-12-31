import { z } from "zod";
import { describe, expect, it } from "vitest";
import type { MetricsSink, ModelCallRecord } from "./base";
import { ModelCallRecordSchema } from "./base";
import { UpstreamError } from "./errors";
import { FakeLlmProvider } from "./fake/provider";
import { MeteringLlmProvider } from "./metering";
import { RetryingLlmProvider } from "./retrying";

function sink(): MetricsSink & { records: ModelCallRecord[] } {
  const records: ModelCallRecord[] = [];
  return { records, record: (r) => void records.push(r) };
}

/** A clock that advances a fixed amount per reading, so latency is assertable. */
function clock(stepMs: number): () => number {
  let now = 1_000;
  return () => {
    const value = now;
    now += stepMs;
    return value;
  };
}

const TEXT = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 10 };
const STRUCTURED = {
  ...TEXT,
  tier: "planner" as const,
  schema: z.object({ ok: z.boolean() }),
  schemaName: "lesson_plan",
  schemaDescription: "d",
};

describe("MeteringLlmProvider", () => {
  it("emits one record per call, valid against the record schema", async () => {
    const out = sink();
    const provider = new MeteringLlmProvider(new FakeLlmProvider(), out, clock(40));
    await provider.generateText(TEXT);

    expect(out.records).toHaveLength(1);
    expect(() => ModelCallRecordSchema.parse(out.records[0])).not.toThrow();
    expect(out.records[0]).toMatchObject({
      provider: "fake",
      tier: "visual",
      outcome: "ok",
      failure: null,
      schemaName: null,
      latencyMs: 40,
    });
  });

  it("names the structured call so billable calls can be attributed", async () => {
    const out = sink();
    const fake = new FakeLlmProvider(() => ({ ok: true }));
    await new MeteringLlmProvider(fake, out).generateStructured(STRUCTURED);
    expect(out.records[0]?.schemaName).toBe("lesson_plan");
    expect(out.records[0]?.tier).toBe("planner");
  });

  // The whole reason usage is pushed rather than returned: output that was paid for and
  // then rejected is exactly what a cost harness must not lose.
  it("keeps the tokens of a call whose output failed schema validation", async () => {
    const out = sink();
    const fake = new FakeLlmProvider(
      () => ({ wrong: 1 }),
      () => "",
      true,
      () => ({ inputTokens: 120, outputTokens: 40 }),
    );
    await expect(
      new MeteringLlmProvider(fake, out).generateStructured(STRUCTURED),
    ).rejects.toThrow();

    expect(out.records).toHaveLength(1);
    expect(out.records[0]).toMatchObject({
      outcome: "failed",
      failure: "invalid_output",
      inputTokens: 120,
      outputTokens: 40,
    });
  });

  it("records null tokens when no response ever arrived", async () => {
    const out = sink();
    const dead = new FakeLlmProvider(() => {
      throw new UpstreamError("fake", "boom");
    });
    await expect(
      new MeteringLlmProvider(dead, out).generateStructured(STRUCTURED),
    ).rejects.toThrow();

    expect(out.records[0]).toMatchObject({ outcome: "failed", model: null, inputTokens: null });
  });

  // Leaving a lesson aborts up to VISUAL_CONCURRENCY calls at once. Without this, every
  // abandoned lesson would write 8 invented "permanent failures" into the measurement data.
  it("calls an abandoned lesson aborted, not failed", async () => {
    const out = sink();
    const controller = new AbortController();
    const fake = new FakeLlmProvider(
      () => ({ ok: true }),
      () => {
        controller.abort();
        throw new Error("The operation was aborted");
      },
    );
    await expect(
      new MeteringLlmProvider(fake, out).generateText({ ...TEXT, signal: controller.signal }),
    ).rejects.toThrow();

    expect(out.records[0]).toMatchObject({ outcome: "aborted", failure: null });
  });

  it("rethrows the original error unchanged", async () => {
    const original = new UpstreamError("fake", "upstream died");
    const dead = new FakeLlmProvider(() => {
      throw original;
    });
    await expect(new MeteringLlmProvider(dead, sink()).generateStructured(STRUCTURED)).rejects.toBe(
      original,
    );
  });

  it("carries the trace so records can be grouped per lesson and step", async () => {
    const out = sink();
    await new MeteringLlmProvider(new FakeLlmProvider(), out).generateText({
      ...TEXT,
      trace: { lessonId: "abc", stepIndex: 2 },
    });
    expect(out.records[0]).toMatchObject({ lessonId: "abc", stepIndex: 2 });
  });

  it("passes the provider's name and availability straight through", () => {
    const provider = new MeteringLlmProvider(
      new FakeLlmProvider(
        () => ({}),
        () => "",
        false,
      ),
      sink(),
    );
    expect(provider.name).toBe("fake");
    expect(provider.isAvailable()).toBe(false);
  });

  // Composed innermost, so a retried call is several records rather than one averaged one.
  it("records every attempt separately when wrapped by the retry policy", async () => {
    const out = sink();
    let attempts = 0;
    const flaky = new FakeLlmProvider(() => {
      attempts += 1;
      if (attempts === 1) throw new UpstreamError("fake", "529");
      return { ok: true };
    });
    const provider = new RetryingLlmProvider(new MeteringLlmProvider(flaky, out), {
      attempts: 1,
      baseDelayMs: 0,
    });
    await provider.generateStructured(STRUCTURED);

    expect(out.records).toHaveLength(2);
    expect(out.records.map((r) => r.outcome)).toEqual(["failed", "ok"]);
  });
});
