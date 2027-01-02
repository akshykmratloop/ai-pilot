import { z } from "zod";
import { FailureKindSchema } from "./retry";

/** Capability tiers in domain vocabulary; each provider maps a tier to a concrete model. */
/**
 * `opener` is its own tier rather than a use of `tutor`: it is the call that owns step 0 and
 * therefore the whole first-picture figure, and folding it into the tutor column would hide
 * it inside the one number this work exists to move.
 *
 * `scene` is its own tier for the same reason, not a reuse of `visual`. The two produce the same
 * thing by entirely different means — one writes ~1,800 tokens of HTML, the other ~150–350 tokens
 * of SceneScript — and 1.8a's whole gate is the comparison between them. Sharing `visual` would put
 * both latencies in one column and make the measurement the task exists for unreadable. It also
 * means the fake provider and the timing record can tell a scene call from the request alone.
 */
export const ModelTierSchema = z.enum(["planner", "opener", "visual", "scene", "tutor"]);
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

/**
 * Which generation of model this attempt wants, in DOMAIN words.
 *
 * Deliberately not a model id. The retry policy lives in core and the model is chosen inside
 * the vendor module; core has to be able to say WHAT IT WANTS without knowing WHAT IT GETS,
 * or the fallback hop would put Anthropic model ids in `retrying.ts` and break the seam rule
 * that keeps every vendor inside `providers/<capability>/<vendor>/`.
 *
 * A provider with only one model per tier ignores it. Unset means `primary`.
 */
export const ModelAttemptSchema = z.enum(["primary", "fallback"]);
export type ModelAttempt = z.infer<typeof ModelAttemptSchema>;

export interface TextRequest {
  tier: ModelTier;
  system: string;
  prompt: string;
  maxTokens: number;
  reasoning?: ReasoningEffort;
  attempt?: ModelAttempt;
  signal?: AbortSignal;
  trace?: ModelCallTrace;
}

export interface StructuredRequest<T> extends TextRequest {
  schema: z.ZodType<T>;
  schemaName: string;
  schemaDescription: string;
}

/**
 * Deltas in order, then nothing. `observe` fires once when the stream ends, exactly as it
 * does for a call, so a streamed answer and an awaited one report usage the same way.
 *
 * Required, not optional, on purpose: the decorator chain is four deep, and an optional
 * method that one decorator forgot to forward would turn this seam silently back into a
 * non-streaming one — with nothing failing to say so.
 */
export type TextStream = AsyncIterable<string>;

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
  /** Wall clock around the provider call, to the LAST token. See `firstDeltaMs` for TTFT. */
  latencyMs: z.number().int().min(0),
  /**
   * Time to the FIRST token, for a streamed call only; null for an awaited one, which has
   * no such moment. This is the only place TTFT can be read from, and §2.3's whole speed
   * story is a TTFT story — `latencyMs` alone cannot distinguish a slow first token from a
   * long answer.
   */
  firstDeltaMs: z.number().int().min(0).nullable(),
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
  /** Same answer as `generateText`, delta by delta. See `TextStream`. */
  stream(request: TextRequest, observe?: UsageObserver): TextStream;
}
