import { z } from "zod";
import { FailureKindSchema } from "./retry";

/** Capability tiers in domain vocabulary; each provider maps a tier to a concrete model. */
export const ModelTierSchema = z.enum(["planner", "visual", "tutor"]);
export type ModelTier = z.infer<typeof ModelTierSchema>;

/**
 * How much deliberation the answer is worth, in domain terms. Providers map this to
 * whatever their vendor calls it, and silently ignore it where the model has no such
 * control. `none` matters most: deliberation before a picture is pure latency.
 */
export type ReasoningEffort = "none" | "low" | "medium" | "high";

/** Groups the records of one logical piece of teaching. Unset means ungrouped. */
export interface ModelCallTrace {
  lessonId?: string;
  stepIndex?: number;
}

export interface TextRequest {
  tier: ModelTier;
  system: string;
  prompt: string;
  maxTokens: number;
  reasoning?: ReasoningEffort;
  signal?: AbortSignal;
  trace?: ModelCallTrace;
}

export interface StructuredRequest<T> extends TextRequest {
  schema: z.ZodType<T>;
  schemaName: string;
  schemaDescription: string;
}

/** What only the vendor module can see about one round trip, in domain words. */
export const ModelUsageSchema = z.object({
  /** The model the provider actually served, read from the response, not from config. */
  model: z.string().min(1),
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  /** Input tokens served from the provider's prompt cache; 0 when it reports none. */
  cachedInputTokens: z.number().int().min(0),
  /** Output tokens spent deliberating; 0 where the provider reports no breakdown. */
  reasoningTokens: z.number().int().min(0),
  /** The answer hit its output ceiling instead of finishing. */
  truncated: z.boolean(),
});
export type ModelUsage = z.infer<typeof ModelUsageSchema>;

/**
 * Push-only. A provider calls it at most once per upstream round trip, as soon as the
 * response exists and BEFORE any validation that can throw: output that was paid for and
 * then rejected is exactly the case this harness must not lose.
 */
export type UsageObserver = (usage: ModelUsage) => void;

export const CallOutcomeSchema = z.enum(["ok", "failed", "aborted"]);
export type CallOutcome = z.infer<typeof CallOutcomeSchema>;

export const ModelCallRecordSchema = z.object({
  provider: z.string().min(1),
  tier: ModelTierSchema,
  /** null when no response arrived: missing credentials, transport failure, timeout. */
  model: z.string().min(1).nullable(),
  /** Wall clock around the provider call. Time to LAST token: nothing here streams yet. */
  latencyMs: z.number().int().min(0),
  inputTokens: z.number().int().min(0).nullable(),
  outputTokens: z.number().int().min(0).nullable(),
  cachedInputTokens: z.number().int().min(0).nullable(),
  reasoningTokens: z.number().int().min(0).nullable(),
  truncated: z.boolean().nullable(),
  outcome: CallOutcomeSchema,
  /** null on success and on a cancelled call; a cancelled lesson is not a failed call. */
  failure: FailureKindSchema.nullable(),
  /** Which structured call this was; null for a text call. */
  schemaName: z.string().min(1).nullable(),
  lessonId: z.string().min(1).nullable(),
  stepIndex: z.number().int().min(0).nullable(),
});
export type ModelCallRecord = z.infer<typeof ModelCallRecordSchema>;

/** Where metered calls go. Implementations must not throw and must not block. */
export interface MetricsSink {
  record(record: ModelCallRecord): void;
}

export interface LlmProvider {
  readonly name: string;
  /** False when credentials are missing; callers must surface a 503, never crash. */
  isAvailable(): boolean;
  /** `observe` is registry-private: only MeteringLlmProvider passes it. Core never does. */
  generateText(request: TextRequest, observe?: UsageObserver): Promise<string>;
  generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T>;
}
