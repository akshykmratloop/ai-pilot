import { z } from "zod";
import { describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { FailureKindSchema, classifyFailure } from "../providers/llm/retry";
import { RetryingLlmProvider } from "../providers/llm/retrying";
import {
  ScriptedLlmProvider,
  TEXT_KEY,
  UnscriptedKeyError,
  failureFor,
  gate,
  type Sleep,
} from "./scriptedProvider";

const TEXT = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 10 };
const planCall = {
  ...TEXT,
  tier: "planner" as const,
  schema: z.object({ ok: z.boolean() }),
  schemaName: "lesson_plan",
  schemaDescription: "d",
};

/** Records what was asked for instead of really waiting. */
function fakeSleep(): Sleep & { waits: number[] } {
  const waits: number[] = [];
  const sleep = ((ms: number) => {
    waits.push(ms);
    return Promise.resolve();
  }) as Sleep & { waits: number[] };
  sleep.waits = waits;
  return sleep;
}

const inner = () => new FakeLlmProvider(() => ({ ok: true }));

describe("failureFor", () => {
  // The whole point: an injected failure is verified against the real policy, not asserted.
  it.each(FailureKindSchema.options)("round-trips %s through the real classifier", (kind) => {
    expect(classifyFailure(failureFor(kind, "fake"))).toBe(kind);
  });
});

describe("ScriptedLlmProvider", () => {
  it("answers through the inner provider and forwards its identity", async () => {
    const scripted = new ScriptedLlmProvider({ inner: inner() });
    await expect(scripted.generateStructured(planCall)).resolves.toEqual({ ok: true });
    expect(scripted.name).toBe("fake");
    expect(scripted.isAvailable()).toBe(true);
  });

  it("waits the scripted delay before answering", async () => {
    const sleep = fakeSleep();
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      sleep,
      script: { [TEXT_KEY]: [{ delayMs: 250 }] },
    });
    await scripted.generateText(TEXT);
    expect(sleep.waits).toEqual([250]);
  });

  it("injects the scripted failure and records it on the timeline", async () => {
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      script: { lesson_plan: [{ fail: "overloaded" }] },
    });
    await expect(scripted.generateStructured(planCall)).rejects.toThrow();
    expect(scripted.timeline).toHaveLength(1);
    expect(scripted.timeline[0]).toMatchObject({
      key: "lesson_plan",
      outcome: "failed",
      failure: "overloaded",
    });
  });

  it("consumes outcomes in arrival order and repeats the last one", async () => {
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      script: { [TEXT_KEY]: [{}, { fail: "timeout" }] },
    });
    await scripted.generateText(TEXT);
    await expect(scripted.generateText(TEXT)).rejects.toThrow();
    await expect(scripted.generateText(TEXT)).rejects.toThrow();
    expect(scripted.timeline.map((call) => call.outcome)).toEqual(["answered", "failed", "failed"]);
  });

  // A gate makes ordering explicit instead of racing two timers and hoping.
  it("holds a call open until its gate is opened", async () => {
    const held = gate();
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      script: { lesson_plan: [{ until: held.promise }] },
    });
    const pending = scripted.generateStructured(planCall);
    expect(scripted.timeline).toHaveLength(0);
    held.open();
    await pending;
    expect(scripted.timeline).toHaveLength(1);
  });

  // Without the race, an abandoned lesson leaves this pending for the whole test file and
  // vitest reports the unhandled rejection somewhere unrelated, much later.
  it("rejects a gated call when the request is aborted", async () => {
    const never = gate();
    const controller = new AbortController();
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      script: { lesson_plan: [{ until: never.promise }] },
    });
    const pending = scripted.generateStructured({ ...planCall, signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toThrow();
  });

  it("orders the timeline by one shared counter, never by a clock", async () => {
    const first = gate();
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      script: { lesson_plan: [{ until: first.promise }], [TEXT_KEY]: [{}] },
    });
    const slow = scripted.generateStructured(planCall);
    await scripted.generateText(TEXT);
    first.open();
    await slow;

    const [text, plan] = scripted.timeline;
    expect(text?.key).toBe(TEXT_KEY);
    expect(plan?.key).toBe("lesson_plan");
    // The gated call started FIRST and settled LAST; a clock could not prove that here.
    expect(plan?.startSeq).toBeLessThan(text?.startSeq ?? 0);
    expect(plan?.endSeq).toBeGreaterThan(text?.endSeq ?? 0);
  });

  // The defect that made the open key space a correctness trap rather than a style nit.
  it("throws on an unknown schema name instead of answering as if scripted", async () => {
    const scripted = new ScriptedLlmProvider({ inner: inner() });
    await expect(
      scripted.generateStructured({ ...planCall, schemaName: "lessonPlan" }),
    ).rejects.toBeInstanceOf(UnscriptedKeyError);
  });

  it("throws in strict mode once a key's script is used up", async () => {
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      strict: true,
      script: { [TEXT_KEY]: [{}] },
    });
    await scripted.generateText(TEXT);
    await expect(scripted.generateText(TEXT)).rejects.toBeInstanceOf(UnscriptedKeyError);
  });

  it("answers an unscripted key when strict mode is off", async () => {
    const scripted = new ScriptedLlmProvider({ inner: inner() });
    await expect(scripted.generateText(TEXT)).resolves.toBeTypeOf("string");
  });

  // What the module is for: proving the retry policy survives a transient upstream failure.
  it("lets the retry policy recover from an injected 529", async () => {
    const scripted = new ScriptedLlmProvider({
      inner: inner(),
      script: { lesson_plan: [{ fail: "overloaded" }, {}] },
    });
    const provider = new RetryingLlmProvider(scripted, { attempts: 1, baseDelayMs: 0 });

    await expect(provider.generateStructured(planCall)).resolves.toEqual({ ok: true });
    expect(scripted.timeline.map((call) => call.outcome)).toEqual(["failed", "answered"]);
    expect(scripted.timeline.map((call) => call.attempt)).toEqual([1, 2]);
  });
});
