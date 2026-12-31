import { z } from "zod";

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
  VISUAL_MODEL: z.string().min(3).default("claude-haiku-5-5"),
  TUTOR_MODEL: z.string().min(3).default("claude-haiku-5-5"),
  ANTHROPIC_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(300_000).default(120_000),
});

export interface AnthropicConfig {
  apiKey: string | undefined;
  models: { planner: string; visual: string; tutor: string };
  timeoutMs: number;
}

export function loadAnthropicConfig(env: Record<string, string | undefined>): AnthropicConfig {
  const parsed = AnthropicEnvSchema.parse(env);
  return {
    apiKey: parsed.ANTHROPIC_API_KEY,
    models: {
      planner: parsed.PLANNER_MODEL,
      visual: parsed.VISUAL_MODEL,
      tutor: parsed.TUTOR_MODEL,
    },
    timeoutMs: parsed.ANTHROPIC_TIMEOUT_MS,
  };
}
