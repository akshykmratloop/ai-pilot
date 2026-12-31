import type { LlmProvider, StructuredRequest, TextRequest } from "./base";
import { withRetry, type FailureKind, type RetryOptions } from "./retry";

export interface RetryLogger {
  warn(details: Record<string, unknown>, message: string): void;
}

export interface RetryingOptions {
  attempts?: number;
  baseDelayMs?: number;
  log?: RetryLogger;
}

/**
 * Wraps any provider with the retry policy, so the rule lives once in core instead of
 * inside each vendor folder. Structured calls additionally get one re-ask when the model
 * returns output that fails schema validation.
 */
export class RetryingLlmProvider implements LlmProvider {
  constructor(
    private readonly inner: LlmProvider,
    private readonly options: RetryingOptions = {},
  ) {}

  get name(): string {
    return this.inner.name;
  }

  isAvailable(): boolean {
    return this.inner.isAvailable();
  }

  generateText(request: TextRequest): Promise<string> {
    return withRetry(() => this.inner.generateText(request), this.optionsFor(request, false));
  }

  generateStructured<T>(request: StructuredRequest<T>): Promise<T> {
    return withRetry(() => this.inner.generateStructured(request), this.optionsFor(request, true));
  }

  private optionsFor(request: TextRequest, retryInvalidOutput: boolean): RetryOptions {
    const { attempts, baseDelayMs, log } = this.options;
    return {
      ...(attempts === undefined ? {} : { attempts }),
      ...(baseDelayMs === undefined ? {} : { baseDelayMs }),
      ...(request.signal ? { signal: request.signal } : {}),
      retryInvalidOutput,
      onRetry: ({
        attempt,
        kind,
        delayMs,
      }: {
        attempt: number;
        kind: FailureKind;
        delayMs: number;
      }) =>
        log?.warn(
          { provider: this.inner.name, tier: request.tier, attempt, kind, delayMs },
          "retrying model call",
        ),
    };
  }
}
