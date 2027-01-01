import type { LangCode } from "@aipilot/protocol";
import type { LlmProvider, MetricsSink, TextRequest } from "./base";
import { createAnthropicProvider } from "./anthropic/provider";
import { cannedStructured, cannedText } from "./fake/cannedTeacher";
import { FakeLlmProvider } from "./fake/provider";
import { MeteringLlmProvider } from "./metering";
import { RetryingLlmProvider, type RetryLogger } from "./retrying";

type Env = Record<string, string | undefined>;
type LlmFactory = (env: Env, options: LlmProviderOptions) => LlmProvider;

/**
 * ONE adapter, feeding the resolved language to BOTH responders.
 *
 * Deliberately not two: wiring the text responder and forgetting the structured one would leave the
 * opener — a `generateStructured` call — answering English inside a lesson that asked for Hindi,
 * and every unit test would still pass, because each responder is also tested as a pure function.
 * Keeping it one call site is what makes that mistake impossible rather than merely unlikely.
 */
function createFakeProvider(options: LlmProviderOptions): LlmProvider {
  const languageOf = options.languageOf;
  if (!languageOf) return new FakeLlmProvider(cannedStructured, cannedText);
  return new FakeLlmProvider(
    (request) => cannedStructured(request, languageOf(request)),
    (request) => cannedText(request, languageOf(request)),
  );
}

const FACTORIES: Record<string, LlmFactory> = {
  anthropic: createAnthropicProvider,
  // Canned answers, not `{}`: a bare fake fails every schema, so every lesson died with
  // `upstream_error` and LLM_PROVIDER=fake was unusable for local runs and the bench.
  fake: (_env, options) => createFakeProvider(options),
};

export const LLM_PROVIDER_NAMES = Object.keys(FACTORIES);

export interface LlmProviderOptions {
  /** Retries after the first attempt; 0 disables the policy (used by tests). */
  retryAttempts?: number;
  retryBaseDelayMs?: number;
  log?: RetryLogger;
  /** Absent: no metering decorator is built at all — no records, no overhead. */
  metrics?: MetricsSink;
  /**
   * Which language a request asked for, resolved by the caller. **Consumed by the fake only.**
   *
   * It lives here rather than on `TextRequest` because nothing in production consumes a language at
   * the seam: the real vendors read it from the prompt like any other instruction, and telemetry
   * does not record one. Widening the request type for a field only a fake reads would put a test
   * need into a production interface; if production ever needs it, `ModelCallTrace` is its home.
   *
   * It is a function rather than a `LangCode` because one provider serves every lesson, and
   * different lessons are in different languages. Absent, the fake answers English.
   */
  languageOf?: (request: TextRequest) => LangCode;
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
  const vendor = factory(env, options);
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
