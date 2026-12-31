import { z } from "zod";
import type { LlmProvider } from "./base";

/**
 * Shared by `retrying.test.ts` and `retrying.stream.test.ts`. The stream rules needed enough
 * cases to push one file past 200 lines, and splitting them beats shortening the cases.
 */

export const PlanSchema = z.object({ title: z.string() });

export function apiError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

type StructuredFn = LlmProvider["generateStructured"];

/** `generateStructured` is generic, so a plain mock needs the interface's own signature. */
export function asStructured(mock: () => Promise<unknown>): StructuredFn {
  return mock as StructuredFn;
}

/** Deltas from an array, so a test states the stream it wants without a generator each time. */
export function streamOf(deltas: readonly string[]): LlmProvider["stream"] {
  return async function* () {
    yield* deltas;
  };
}

export function stub(overrides: Partial<LlmProvider>): LlmProvider {
  return {
    name: "stub",
    isAvailable: () => true,
    generateText: () => Promise.resolve("text"),
    generateStructured: asStructured(() => Promise.resolve({ title: "plan" })),
    stream: streamOf(["text"]),
    ...overrides,
  };
}

export const textRequest = { tier: "visual" as const, system: "s", prompt: "p", maxTokens: 100 };

export const structuredRequest = {
  ...textRequest,
  tier: "planner" as const,
  schema: PlanSchema,
  schemaName: "lesson_plan",
  schemaDescription: "a plan",
};

export const drain = async (stream: AsyncIterable<string>): Promise<string[]> => {
  const deltas: string[] = [];
  for await (const delta of stream) deltas.push(delta);
  return deltas;
};
