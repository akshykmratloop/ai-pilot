import type { LlmProvider } from "./base";
import { createAnthropicProvider } from "./anthropic/provider";
import { FakeLlmProvider } from "./fake/provider";
import { RetryingLlmProvider, type RetryLogger } from "./retrying";

type Env = Record<string, string | undefined>;
type LlmFactory = (env: Env) => LlmProvider;

const FACTORIES: Record<string, LlmFactory> = {
  anthropic: createAnthropicProvider,
  fake: () => new FakeLlmProvider(),
};

export const LLM_PROVIDER_NAMES = Object.keys(FACTORIES);

export interface LlmProviderOptions {
  /** Retries after the first attempt; 0 disables the policy (used by tests). */
  retryAttempts?: number;
  retryBaseDelayMs?: number;
  log?: RetryLogger;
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
  const provider = factory(env);
  const attempts = options.retryAttempts ?? 1;
  if (attempts <= 0) return provider;
  return new RetryingLlmProvider(provider, {
    attempts,
    ...(options.retryBaseDelayMs === undefined ? {} : { baseDelayMs: options.retryBaseDelayMs }),
    ...(options.log ? { log: options.log } : {}),
  });
}
