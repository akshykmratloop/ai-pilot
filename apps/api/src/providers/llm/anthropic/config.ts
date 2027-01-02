import { z } from "zod";
import type { ModelAttempt, ModelTier } from "../base";

/** A blank key means "not configured", so the provider registers unavailable instead of crashing. */
const OptionalApiKey = z
  .preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  }, z.string().min(20).optional())
  .describe("Anthropic API key; blank or absent registers the provider as unavailable");

const AnthropicEnvSchema = z.object({
  ANTHROPIC_API_KEY: OptionalApiKey,
  // Measured 2026-12-31 against the real prompts: Fable 5.2 at low effort reaches the
  // first parseable step in 5.60 s versus 38.52 s on 5.1, with zero thinking tokens;
  // Haiku 5.5 writes a picture at 278 tok/s versus 133, so 7.7 s versus 14.0 s.
  PLANNER_MODEL: z.string().min(3).default("claude-fable-5-2"),
  // The opener owns step 0, so it is the fast model, never the planner's.
  OPENER_MODEL: z.string().min(3).default("claude-haiku-5-5"),
  VISUAL_MODEL: z.string().min(3).default("claude-haiku-5-5"),
  TUTOR_MODEL: z.string().min(3).default("claude-haiku-5-5"),
  // The second model, tried once after the retries are spent and only after a transient
  // failure. The previous generation of each tier: known-good, available on the same key,
  // and a genuinely different endpoint rather than the same one under another name.
  PLANNER_MODEL_FALLBACK: z.string().min(3).default("claude-fable-5-1"),
  OPENER_MODEL_FALLBACK: z.string().min(3).default("claude-haiku-4-5-20251001"),
  VISUAL_MODEL_FALLBACK: z.string().min(3).default("claude-haiku-4-5-20251001"),
  TUTOR_MODEL_FALLBACK: z.string().min(3).default("claude-haiku-4-5-20251001"),
  ANTHROPIC_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(300_000).default(120_000),
  // 0 by default so every retry is the core policy's and shows up as its own record.
  // SDK-internal retries hide one to three HTTP calls inside a single latency number and
  // report only the last attempt's tokens. The core RetryingLlmProvider still retries, so
  // this moves retrying, it does not remove it — which is what retrying.ts already says it
  // is for. It also takes a hardcoded limit out of provider.ts.
  ANTHROPIC_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(0),
});

export interface AnthropicConfig {
  apiKey: string | undefined;
  /**
   * Keyed by the attempt enum and then the tier enum, so neither a new tier nor a new
   * attempt kind can be added without a model to serve it.
   */
  models: Record<ModelAttempt, Record<ModelTier, string>>;
  timeoutMs: number;
  maxRetries: number;
}

export function loadAnthropicConfig(env: Record<string, string | undefined>): AnthropicConfig {
  const parsed = AnthropicEnvSchema.parse(env);
  return {
    apiKey: parsed.ANTHROPIC_API_KEY,
    models: {
      primary: {
        planner: parsed.PLANNER_MODEL,
        opener: parsed.OPENER_MODEL,
        visual: parsed.VISUAL_MODEL,
        // §3.9 gives the scene and the picture the SAME model (`VISUAL_MODEL`) and there is no
        // `SCENE_MODEL` to configure separately. The tier is split anyway, because it is the unit
        // the 1.8a gate measures: one model, two columns in the timing record.
        scene: parsed.VISUAL_MODEL,
        tutor: parsed.TUTOR_MODEL,
      },
      fallback: {
        planner: parsed.PLANNER_MODEL_FALLBACK,
        opener: parsed.OPENER_MODEL_FALLBACK,
        visual: parsed.VISUAL_MODEL_FALLBACK,
        scene: parsed.VISUAL_MODEL_FALLBACK,
        tutor: parsed.TUTOR_MODEL_FALLBACK,
      },
    },
    timeoutMs: parsed.ANTHROPIC_TIMEOUT_MS,
    maxRetries: parsed.ANTHROPIC_MAX_RETRIES,
  };
}
