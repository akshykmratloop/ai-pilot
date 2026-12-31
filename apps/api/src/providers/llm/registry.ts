import type { LlmProvider } from "./base";
import { createAnthropicProvider } from "./anthropic/provider";
import { FakeLlmProvider } from "./fake/provider";

type Env = Record<string, string | undefined>;
type LlmFactory = (env: Env) => LlmProvider;

const FACTORIES: Record<string, LlmFactory> = {
  anthropic: createAnthropicProvider,
  fake: () => new FakeLlmProvider(),
};

export const LLM_PROVIDER_NAMES = Object.keys(FACTORIES);

export function createLlmProvider(name: string, env: Env): LlmProvider {
  const factory = FACTORIES[name];
  if (!factory) {
    throw new Error(
      `Unknown LLM_PROVIDER "${name}". Expected one of: ${LLM_PROVIDER_NAMES.join(", ")}`,
    );
  }
  return factory(env);
}
