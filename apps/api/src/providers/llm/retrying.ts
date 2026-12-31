import type {
  LlmProvider,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "./base";
import { withRetry, type FailureKind, type RetryAttemptInfo, type RetryOptions } from "./retry";

/**
 * Asks for the fallback model on the one extra attempt, and changes nothing otherwise.
 *
 * The returned request still carries a tier and never a model id: the vendor resolves
 * `attempt` to a concrete model inside its own folder, which is what lets a core decorator
 * drive a model switch without importing a vendor's ids.
 */
function forAttempt<R extends TextRequest>(request: R, info: RetryAttemptInfo): R {
  return info.isFallback ? { ...request, attempt: "fallback" } : request;
}

export interface RetryLogger {
  warn(details: Record<string, unknown>, message: string): void;
}

export const RETRYING_LOG = "retrying model call";
/** Its own message, because `delayMs: 0` on a "retrying" line reads like a bug otherwise. */
export const FALLBACK_MESSAGE = "falling back to the second model";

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
      (info) => this.inner.generateText(forAttempt(request, info), observe),
      this.optionsFor(request, false),
    );
  }

  generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    return withRetry(
      (info) => this.inner.generateStructured(forAttempt(request, info), observe),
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
   *
   * The fallback hop rides the same loop and so obeys the same rule: a different model is
   * tried only while nothing has been yielded, never after the student has seen a word.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    const started = await withRetry(
      async (info) => {
        const attempted = forAttempt(request, info);
        const iterator = this.inner.stream(attempted, observe)[Symbol.asyncIterator]();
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
      // Always on. §3.3's policy is retry → fallback → reduced plan, and a lesson that dies
      // while a second model was available is the failure this whole chain exists to remove.
      fallbackAttempt: true,
      onRetry: ({
        attempt,
        kind,
        delayMs,
        isFallback,
      }: {
        attempt: number;
        kind: FailureKind;
        delayMs: number;
        isFallback: boolean;
      }) =>
        log?.warn(
          { provider: this.inner.name, tier: request.tier, attempt, kind, delayMs, isFallback },
          isFallback ? FALLBACK_MESSAGE : RETRYING_LOG,
        ),
    };
  }
}
