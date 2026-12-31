import type {
  LlmProvider,
  ModelUsage,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "../base";
import { InvalidModelOutputError } from "../errors";

export type StructuredResponder = (request: StructuredRequest<unknown>) => unknown;
export type TextResponder = (request: TextRequest) => string;
/** Lets a test state the counts it wants; it must never guess them. */
export type UsageResponder = (request: TextRequest) => Partial<ModelUsage>;

const FAKE_MODEL = "fake-model";

/**
 * Zeros, not estimates. A double cannot know a token count, and a plausible-looking
 * invented number is indistinguishable from a real one once it is in the measurement
 * table. Tests that need non-zero counts inject them.
 */
const NO_USAGE: ModelUsage = {
  model: FAKE_MODEL,
  inputTokens: 0,
  outputTokens: 0,
  cachedInputTokens: 0,
  reasoningTokens: 0,
  truncated: false,
};

/** Deterministic in-memory provider so core tests never touch the network. */
export class FakeLlmProvider implements LlmProvider {
  readonly name = "fake";
  readonly calls: Array<TextRequest | StructuredRequest<unknown>> = [];

  constructor(
    private readonly structured: StructuredResponder = () => ({}),
    private readonly text: TextResponder = () => "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
    private readonly available = true,
    private readonly usage: UsageResponder = () => ({}),
  ) {}

  isAvailable(): boolean {
    return this.available;
  }

  async generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    this.calls.push(request);
    observe?.({ ...NO_USAGE, ...this.usage(request) });
    return this.text(request);
  }

  /**
   * The same answer as `generateText`, cut into deltas, so a streaming consumer can be tested
   * without a network. Split per word rather than per character: a one-delta stream would let
   * a consumer that only ever reads the first delta pass.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    // Checked before the call is recorded, because an aborted request is not a call. The
    // contract suite caught that this double answered an already-cancelled stream happily,
    // which would have let every abort test pass against the fake while proving nothing.
    request.signal?.throwIfAborted();
    this.calls.push(request);
    const text = this.text(request);
    for (const piece of text.split(/(?<=\s)/)) {
      if (piece.length > 0) yield piece;
    }
    observe?.({ ...NO_USAGE, ...this.usage(request) });
  }

  async generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    this.calls.push(request as StructuredRequest<unknown>);
    const raw = this.structured(request as StructuredRequest<unknown>);
    // Reported before the schema check, exactly as the vendor does, so the fake exercises
    // the paid-then-rejected path that a return-value design would lose.
    observe?.({ ...NO_USAGE, ...this.usage(request) });
    const parsed = request.schema.safeParse(raw);
    if (!parsed.success) {
      throw new InvalidModelOutputError(this.name, "Fake output failed schema", parsed.error);
    }
    return parsed.data;
  }
}
