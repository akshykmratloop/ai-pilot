import { z } from "zod";

const AppEnvSchema = z.object({
  LLM_PROVIDER: z.string().min(1).default("anthropic"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().min(1).default("0.0.0.0"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(10_000).default(20),
  LESSON_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(120),
  VISUAL_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(4),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type AppConfig = z.infer<typeof AppEnvSchema>;

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  return AppEnvSchema.parse(env);
}
