import type {
  LlmProvider,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "./base";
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

  generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    return withRetry(
      () => this.inner.generateText(request, observe),
      this.optionsFor(request, false),
    );
  }

  generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    return withRetry(
      () => this.inner.generateStructured(request, observe),
      this.optionsFor(request, true),
    );
  }

  /**
   * A stream is retried only while it has produced nothing. Once a delta has been handed to
   * the consumer, a second attempt would repeat output the consumer already acted on, so the
   * drain below sits OUTSIDE the retry and a late failure propagates untouched.
   *
   * `withRetry` wraps exactly the retryable part — opening the stream and pulling the first
   * delta — rather than this method hand-rolling a second copy of the policy. That keeps one
   * retry loop in the codebase, so classification, backoff, the `signal.aborted` guard and
   * the retry log cannot drift apart between the awaited and the streamed path. The guard
   * matters here in particular: `classifyFailure` maps `AbortError` to the transient
   * `timeout`, so without it an aborted slow stream would be retried.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    const started = await withRetry(
      async () => {
        const iterator = this.inner.stream(request, observe)[Symbol.asyncIterator]();
        try {
          return { iterator, first: await iterator.next() };
        } catch (error) {
          // Without this, every retried attempt leaves one upstream stream open behind it.
          await iterator.return?.();
          throw error;
        }
      },
      this.optionsFor(request, false),
    );

    if (started.first.done === true) return;
    yield started.first.value;
    for (let next = await started.iterator.next(); next.done !== true;) {
      yield next.value;
      next = await started.iterator.next();
    }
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
