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
  PLANNER_MODEL: z.string().min(3).default("claude-fable-5-1"),
  VISUAL_MODEL: z.string().min(3).default("claude-haiku-4-5-20251001"),
  TUTOR_MODEL: z.string().min(3).default("claude-haiku-4-5-20251001"),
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
