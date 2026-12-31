import { describe, expect, it } from "vitest";
import type { ModelCallRecord } from "../providers/llm/base";
import {
  CollectingMetricsSink,
  createLogMetricsSink,
  guardMetricsSink,
  type MetricsLogger,
} from "./modelMetrics";

const record = (over: Partial<ModelCallRecord> = {}): ModelCallRecord => ({
  provider: "fake",
  tier: "visual",
  model: "fake-model",
  latencyMs: 10,
  firstDeltaMs: null,
  inputTokens: 1,
  outputTokens: 2,
  cachedInputTokens: 0,
  reasoningTokens: 0,
  truncated: false,
  outcome: "ok",
  failure: null,
  schemaName: null,
  lessonId: null,
  stepIndex: null,
  ...over,
});

function logger(): MetricsLogger & { infos: unknown[][]; warns: unknown[][] } {
  const infos: unknown[][] = [];
  const warns: unknown[][] = [];
  return {
    infos,
    warns,
    info: (details, message) => void infos.push([details, message]),
    warn: (details, message) => void warns.push([details, message]),
  };
}

describe("createLogMetricsSink", () => {
  it("writes one structured line per call", () => {
    const log = logger();
    createLogMetricsSink(log).record(record({ tier: "planner" }));
    expect(log.infos).toHaveLength(1);
    expect(log.infos[0]?.[1]).toBe("model call");
    expect(log.infos[0]?.[0]).toMatchObject({ tier: "planner", provider: "fake" });
  });

  // backend.md: never log keys or full prompts. The record has no prompt field at all, and
  // this asserts the logged object carries nothing beyond the record's own keys.
  it("logs no prompt, no output and no key", () => {
    const log = logger();
    createLogMetricsSink(log).record(record());
    const logged = log.infos[0]?.[0] as Record<string, unknown>;
    expect(Object.keys(logged).sort()).toEqual(Object.keys(record()).sort());
  });
});

describe("guardMetricsSink", () => {
  // A measurement tool must never be able to end a lesson.
  it("keeps a throwing sink from reaching the teaching path", () => {
    const log = logger();
    const guarded = guardMetricsSink(
      {
        record: () => {
          throw new Error("disk full");
        },
      },
      log,
    );
    expect(() => guarded.record(record())).not.toThrow();
  });

  // ...but it must not vanish quietly either: rule 10 forbids a silent catch.
  it("reports the failure instead of swallowing it", () => {
    const log = logger();
    guardMetricsSink(
      {
        record: () => {
          throw new Error("disk full");
        },
      },
      log,
    ).record(record());
    expect(log.warns).toHaveLength(1);
    expect(log.warns[0]?.[0]).toMatchObject({ reason: "disk full", provider: "fake" });
  });

  it("passes a healthy record through untouched", () => {
    const seen: ModelCallRecord[] = [];
    guardMetricsSink({ record: (r) => void seen.push(r) }, logger()).record(record());
    expect(seen).toHaveLength(1);
  });
});

describe("CollectingMetricsSink", () => {
  it("keeps records in call order and groups them by lesson", () => {
    const sink = new CollectingMetricsSink();
    sink.record(record({ lessonId: "a", tier: "planner" }));
    sink.record(record({ lessonId: "b" }));
    sink.record(record({ lessonId: "a", stepIndex: 1 }));

    expect(sink.records).toHaveLength(3);
    expect(sink.forLesson("a").map((r) => r.tier)).toEqual(["planner", "visual"]);
    expect(sink.forLesson("missing")).toEqual([]);
  });
});
