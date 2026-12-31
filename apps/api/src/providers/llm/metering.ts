import type {
  LlmProvider,
  MetricsSink,
  ModelCallRecord,
  ModelUsage,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "./base";
import { classifyFailure, type FailureKind } from "./retry";

interface MeteredCall {
  request: TextRequest;
  schemaName: string | null;
  usage: ModelUsage | undefined;
  startedAt: number;
  failure: FailureKind | null;
  aborted: boolean;
  /** Only a streamed call has a first token; an awaited one records null. */
  firstDeltaAt?: number | undefined;
}

/**
 * Times every call, pairs it with the usage the vendor module pushes back, and emits one
 * record per upstream round trip. Composed INSIDE the retry decorator, so a retried call
 * produces one record per attempt, each with its own latency, tokens and outcome. Latency
 * is measured here rather than inside each vendor folder, for the same reason the retry
 * rule lives here: one implementation, and the fake gets it for free.
 */
export class MeteringLlmProvider implements LlmProvider {
  constructor(
    private readonly inner: LlmProvider,
    private readonly sink: MetricsSink,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get name(): string {
    return this.inner.name;
  }

  isAvailable(): boolean {
    return this.inner.isAvailable();
  }

  generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    return this.run(request, null, (seen) => this.inner.generateText(request, seen), observe);
  }

  generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    return this.run(
      request,
      request.schemaName,
      (seen) => this.inner.generateStructured(request, seen),
      observe,
    );
  }

  /**
   * One record when the stream ends, whatever ended it, plus the only TTFT this system can
   * read. The usage the vendor pushes back arrives at the end too, so a partial answer the
   * owner was still charged for is reported exactly as a rejected schema already is.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    let usage: ModelUsage | undefined;
    const seen: UsageObserver = (value) => {
      usage = value;
      observe?.(value);
    };
    const startedAt = this.now();
    let firstDeltaAt: number | undefined;
    try {
      for await (const delta of this.inner.stream(request, seen)) {
        firstDeltaAt ??= this.now();
        yield delta;
      }
      this.emit({
        request,
        schemaName: null,
        usage,
        startedAt,
        failure: null,
        aborted: false,
        firstDeltaAt,
      });
    } catch (error) {
      // Same abort reasoning as `run`: a cancelled lesson is not a failed call.
      const aborted = request.signal?.aborted === true;
      const failure = aborted ? null : classifyFailure(error);
      this.emit({ request, schemaName: null, usage, startedAt, failure, aborted, firstDeltaAt });
      throw error;
    }
  }

  private async run<T>(
    request: TextRequest,
    schemaName: string | null,
    call: (observe: UsageObserver) => Promise<T>,
    outer: UsageObserver | undefined,
  ): Promise<T> {
    let usage: ModelUsage | undefined;
    const seen: UsageObserver = (value) => {
      usage = value;
      outer?.(value); // chained, so decorator order can never silently lose a report
    };
    const startedAt = this.now();
    try {
      const result = await call(seen);
      this.emit({ request, schemaName, usage, startedAt, failure: null, aborted: false });
      return result;
    } catch (error) {
      // APIUserAbortError carries no status and its name is not in TIMEOUT_NAMES, so
      // classifyFailure calls a cancelled lesson "permanent". Leaving a lesson aborts up
      // to VISUAL_CONCURRENCY calls at once, so without this branch every abandoned
      // lesson writes 8 invented permanent failures into the measurement data.
      const aborted = request.signal?.aborted === true;
      const failure = aborted ? null : classifyFailure(error);
      this.emit({ request, schemaName, usage, startedAt, failure, aborted });
      throw error; // rethrown unchanged: nothing is swallowed and no error is retyped
    }
  }

  private emit(call: MeteredCall): void {
    const { request, usage, failure, aborted } = call;
    const record: ModelCallRecord = {
      provider: this.inner.name,
      tier: request.tier,
      model: usage?.model ?? null,
      latencyMs: Math.round(this.now() - call.startedAt),
      firstDeltaMs:
        call.firstDeltaAt === undefined ? null : Math.round(call.firstDeltaAt - call.startedAt),
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      cachedInputTokens: usage?.cachedInputTokens ?? null,
      reasoningTokens: usage?.reasoningTokens ?? null,
      truncated: usage?.truncated ?? null,
      outcome: aborted ? "aborted" : failure === null ? "ok" : "failed",
      failure,
      schemaName: call.schemaName,
      lessonId: request.trace?.lessonId ?? null,
      stepIndex: request.trace?.stepIndex ?? null,
    };
    this.sink.record(record);
  }
}
