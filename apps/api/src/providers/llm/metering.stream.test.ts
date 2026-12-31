import { describe, expect, it } from "vitest";
import type { MetricsSink, ModelCallRecord, TextStream } from "./base";
import { ModelCallRecordSchema } from "./base";
import { UpstreamError } from "./errors";
import { FakeLlmProvider } from "./fake/provider";
import { MeteringLlmProvider } from "./metering";

/**
 * The streamed half of metering, split from `metering.test.ts` to keep both inside the
 * 200-line rule. What matters here is that a stream is ONE record, not one per delta, and
 * that `firstDeltaMs` is the only place TTFT can be read from.
 */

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

/** Subclassed, not spread: spreading an instance drops its prototype methods. */
class FailsMidStream extends FakeLlmProvider {
  override async *stream(): TextStream {
    yield "half ";
    throw new UpstreamError("fake", "died mid-stream");
  }
}

const TEXT = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 10 };

const drain = async (stream: TextStream): Promise<string[]> => {
  const deltas: string[] = [];
  for await (const delta of stream) deltas.push(delta);
  return deltas;
};

describe("MeteringLlmProvider.stream", () => {
  it("emits exactly one record for a whole stream, with the first-token time", async () => {
    const out = sink();
    // "a b c" splits into three deltas, so a per-delta record would show up as 3 here.
    const inner = new FakeLlmProvider(undefined, () => "a b c");
    const provider = new MeteringLlmProvider(inner, out, clock(40));

    const deltas = await drain(provider.stream(TEXT));

    expect(deltas.length).toBeGreaterThan(1);
    expect(out.records).toHaveLength(1);
    expect(ModelCallRecordSchema.safeParse(out.records[0]).success).toBe(true);
    expect(out.records[0]?.outcome).toBe("ok");
    // Read one tick after the start, and necessarily inside the total latency.
    expect(out.records[0]?.firstDeltaMs).toBe(40);
    expect(out.records[0]?.latencyMs).toBeGreaterThan(out.records[0]?.firstDeltaMs ?? 0);
  });

  it("still records a stream that failed after delivering output", async () => {
    const out = sink();
    const provider = new MeteringLlmProvider(new FailsMidStream(), out, clock(40));

    await expect(drain(provider.stream(TEXT))).rejects.toThrow(UpstreamError);

    expect(out.records).toHaveLength(1);
    expect(out.records[0]?.outcome).toBe("failed");
    // Output reached the consumer, so TTFT is real even though the call ended badly.
    expect(out.records[0]?.firstDeltaMs).not.toBeNull();
  });

  it("records an awaited call with no first-token time, because it has none", async () => {
    const out = sink();
    const provider = new MeteringLlmProvider(new FakeLlmProvider(), out, clock(40));
    await provider.generateText(TEXT);

    expect(out.records[0]?.firstDeltaMs).toBeNull();
  });
});
