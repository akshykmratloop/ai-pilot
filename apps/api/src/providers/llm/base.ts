import type { z } from "zod";

/** Capability tiers in domain vocabulary; each provider maps a tier to a concrete model. */
export type ModelTier = "planner" | "visual" | "tutor";

export interface TextRequest {
  tier: ModelTier;
  system: string;
  prompt: string;
  maxTokens: number;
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
