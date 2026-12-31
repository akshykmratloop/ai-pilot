import type { z } from "zod";

/** Capability tiers in domain vocabulary; each provider maps a tier to a concrete model. */
export type ModelTier = "planner" | "visual" | "tutor";

/**
 * How much deliberation the answer is worth, in domain terms. Providers map this to
 * whatever their vendor calls it, and silently ignore it where the model has no such
 * control. `none` matters most: deliberation before a picture is pure latency.
 */
export type ReasoningEffort = "none" | "low" | "medium" | "high";

export interface TextRequest {
  tier: ModelTier;
  system: string;
  prompt: string;
  maxTokens: number;
  reasoning?: ReasoningEffort;
  signal?: AbortSignal;
}

export interface StructuredRequest<T> extends TextRequest {
  schema: z.ZodType<T>;
  schemaName: string;
  schemaDescription: string;
}

export interface LlmProvider {
  readonly name: string;
  /** False when credentials are missing; callers must surface a 503, never crash. */
  isAvailable(): boolean;
  generateText(request: TextRequest): Promise<string>;
  generateStructured<T>(request: StructuredRequest<T>): Promise<T>;
}
