import type { LlmProvider, MetricsSink } from "./base";
import { createAnthropicProvider } from "./anthropic/provider";
import { cannedStructured, cannedText } from "./fake/cannedTeacher";
import { FakeLlmProvider } from "./fake/provider";
import { MeteringLlmProvider } from "./metering";
import { RetryingLlmProvider, type RetryLogger } from "./retrying";

type Env = Record<string, string | undefined>;
type LlmFactory = (env: Env) => LlmProvider;

const FACTORIES: Record<string, LlmFactory> = {
  anthropic: createAnthropicProvider,
  // Canned answers, not `{}`: a bare fake fails every schema, so every lesson died with
  // `upstream_error` and LLM_PROVIDER=fake was unusable for local runs and the bench.
  fake: () => new FakeLlmProvider(cannedStructured, cannedText),
};

export const LLM_PROVIDER_NAMES = Object.keys(FACTORIES);

export interface LlmProviderOptions {
  /** Retries after the first attempt; 0 disables the policy (used by tests). */
  retryAttempts?: number;
  retryBaseDelayMs?: number;
  log?: RetryLogger;
  /** Absent: no metering decorator is built at all — no records, no overhead. */
  metrics?: MetricsSink;
}

export function createLlmProvider(
  name: string,
  env: Env,
  options: LlmProviderOptions = {},
): LlmProvider {
  const factory = FACTORIES[name];
  if (!factory) {
    throw new Error(
      `Unknown LLM_PROVIDER "${name}". Expected one of: ${LLM_PROVIDER_NAMES.join(", ")}`,
    );
  }
  const vendor = factory(env);
  // Metering goes INNERMOST, so one record is emitted per upstream round trip; the retry
  // decorator above it turns a retried call into several records, each with its own
  // latency, tokens and outcome. That is the granularity a cost and latency harness needs.
  const provider = options.metrics ? new MeteringLlmProvider(vendor, options.metrics) : vendor;
  const attempts = options.retryAttempts ?? 1;
  if (attempts <= 0) return provider;
  return new RetryingLlmProvider(provider, {
    attempts,
    ...(options.retryBaseDelayMs === undefined ? {} : { baseDelayMs: options.retryBaseDelayMs }),
    ...(options.log ? { log: options.log } : {}),
  });
}
