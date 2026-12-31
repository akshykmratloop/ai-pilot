import type {
  LlmProvider,
  ModelTier,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "./base";
import { ModelTierSchema } from "./base";

/** How many calls each tier was asked for. Not billable requests — see the class comment. */
export type ModelCallCounts = Record<ModelTier, number>;

/**
 * Built from the enum, by a typed loop rather than `Object.fromEntries` + a cast: a cast is
 * exactly how the next tier gets silently missed, and a tier missing from the counts is a
 * tier missing from the measurement.
 */
const emptyCounts = (): ModelCallCounts => {
  const counts = {} as ModelCallCounts;
  for (const tier of ModelTierSchema.options) counts[tier] = 0;
  return counts;
};

/**
 * Counts calls per tier, so one lesson's record can say how much teaching it asked for.
 *
 * WHAT THIS COUNTS, EXACTLY: logical calls, not upstream requests. This decorator is
 * applied by the timing recorder, which wraps the provider the registry already built —
 * and that one is `Retrying(…)`. A call retried twice therefore counts ONCE here. The
 * honest figure for billable upstream requests per tier is `counts[tier] + retries[tier]`,
 * and the retries are NOT in this count or in the lesson record: the bench counts
 * "retrying model call" lines from the same stdout stream. Do not read `counts` alone as
 * spend.
 *
 * `observe` is forwarded rather than dropped: the metering decorator passes it to the
 * vendor, so any decorator in between that swallowed it would silently cost the harness
 * every usage report, with nothing failing to say so.
 */
export class CountingLlmProvider implements LlmProvider {
  private readonly tally: ModelCallCounts = emptyCounts();

  constructor(private readonly inner: LlmProvider) {}

  /** Forwarded, never its own: a retry log line must name the vendor, not the decorator. */
  get name(): string {
    return this.inner.name;
  }

  isAvailable(): boolean {
    return this.inner.isAvailable();
  }

  generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    this.tally[request.tier] += 1;
    return this.inner.generateText(request, observe);
  }

  generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    this.tally[request.tier] += 1;
    return this.inner.generateStructured(request, observe);
  }

  /** One stream is one logical call, counted when it is asked for, not per delta. */
  stream(request: TextRequest, observe?: UsageObserver): TextStream {
    this.tally[request.tier] += 1;
    return this.inner.stream(request, observe);
  }

  /** A copy, so a caller holding a snapshot cannot watch it change underneath them. */
  counts(): ModelCallCounts {
    return { ...this.tally };
  }
}
