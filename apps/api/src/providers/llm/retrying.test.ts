import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import type { LlmProvider } from "./base";
import { InvalidModelOutputError, UpstreamError } from "./errors";
import { RetryingLlmProvider } from "./retrying";

const PlanSchema = z.object({ title: z.string() });

function apiError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

type StructuredFn = LlmProvider["generateStructured"];

/** `generateStructured` is generic, so a plain mock needs the interface's own signature. */
function asStructured(mock: () => Promise<unknown>): StructuredFn {
  return mock as StructuredFn;
}

function stub(overrides: Partial<LlmProvider>): LlmProvider {
  return {
    name: "stub",
    isAvailable: () => true,
    generateText: () => Promise.resolve("text"),
    generateStructured: asStructured(() => Promise.resolve({ title: "plan" })),
    ...overrides,
  };
}

const textRequest = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 100 };
const structuredRequest = {
  ...textRequest,
  tier: "planner" as const,
  schema: PlanSchema,
  schemaName: "lesson_plan",
  schemaDescription: "a plan",
};

describe("RetryingLlmProvider", () => {
  it("passes the inner provider's identity and availability through", () => {
    const provider = new RetryingLlmProvider(stub({ name: "anthropic", isAvailable: () => false }));
    expect(provider.name).toBe("anthropic");
    expect(provider.isAvailable()).toBe(false);
  });

  it("retries a transient text failure and logs it once", async () => {
    const generateText = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new UpstreamError("stub", "boom", apiError(529)))
      .mockResolvedValue("picture");
    const log = { warn: vi.fn() };
    const provider = new RetryingLlmProvider(stub({ generateText }), { baseDelayMs: 0, log });

    await expect(provider.generateText(textRequest)).resolves.toBe("picture");
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0]?.[0]).toMatchObject({ kind: "overloaded", tier: "visual" });
  });

  // The measured cause of 2 of 9 dead lessons: the planner returned output that failed
  // schema validation and nothing asked it again.
  it("re-asks once when structured output fails schema validation", async () => {
    const generateStructured = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new InvalidModelOutputError("stub", "schema validation failed"))
      .mockResolvedValue({ title: "plan" });
    const provider = new RetryingLlmProvider(
      stub({ generateStructured: asStructured(generateStructured) }),
      { baseDelayMs: 0 },
    );

    await expect(provider.generateStructured(structuredRequest)).resolves.toEqual({
      title: "plan",
    });
    expect(generateStructured).toHaveBeenCalledTimes(2);
  });

  it("does not re-ask a text call that returned unusable output", async () => {
    const generateText = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new InvalidModelOutputError("stub", "no text"));
    const provider = new RetryingLlmProvider(stub({ generateText }), { baseDelayMs: 0 });

    await expect(provider.generateText(textRequest)).rejects.toThrow(InvalidModelOutputError);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("does not retry a permanent failure", async () => {
    const generateStructured = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValue(new UpstreamError("stub", "bad request", apiError(400)));
    const provider = new RetryingLlmProvider(
      stub({ generateStructured: asStructured(generateStructured) }),
      { baseDelayMs: 0 },
    );

    await expect(provider.generateStructured(structuredRequest)).rejects.toThrow(UpstreamError);
    expect(generateStructured).toHaveBeenCalledTimes(1);
  });

  it("stops when the request is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const generateText = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new UpstreamError("stub", "boom", apiError(529)));
    const provider = new RetryingLlmProvider(stub({ generateText }), { baseDelayMs: 0 });

    await expect(
      provider.generateText({ ...textRequest, signal: controller.signal }),
    ).rejects.toThrow(UpstreamError);
    expect(generateText).toHaveBeenCalledTimes(1);
  });
});
