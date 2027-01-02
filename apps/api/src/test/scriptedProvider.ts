import type {
  LlmProvider,
  ModelTier,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "../providers/llm/base";
import { InvalidModelOutputError, LlmError, UpstreamError } from "../providers/llm/errors";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import type { FailureKind } from "../providers/llm/retry";

/** The key every `generateText` call uses; structured calls key off `schemaName`. */
export const TEXT_KEY = "text";

/**
 * Streams key by tier, not by `TEXT_KEY`: once the planner streams NDJSON and the visual
 * tier streams HTML, a single shared key would make a planner stream and a picture stream
 * indistinguishable, and a script aimed at one would be consumed by the other.
 *
 * Typed against `ModelTier` so adding a tier is a compile error here rather than a stream
 * that silently has no key.
 */
export const STREAM_KEYS = {
  planner: "stream:planner",
  opener: "stream:opener",
  visual: "stream:visual",
  scene: "stream:scene",
  tutor: "stream:tutor",
} as const satisfies Record<ModelTier, string>;

/**
 * A CLOSED key space. An open `Record<string, …>` was the design's worst defect: a typo
 * or a stale name returned `{}`, the provider answered instantly, the lesson reached
 * `done`, and the test passed green while proving nothing — the exact failure this double
 * exists to catch.
 */
export type ScriptKey =
  | typeof TEXT_KEY
  | "moderation_verdict"
  | "lesson_opener"
  | "lesson_step_retry"
  | "lesson_reduced_plan"
  /**
   * No longer a schema the lesson path asks for — the planner streams NDJSON under
   * `STREAM_KEYS.planner` — but kept as a key because several provider tests use it as a
   * plausible structured call with their own stubs. Removing it would churn those files
   * without testing anything new.
   */
  | "lesson_plan"
  | "teacher_answer"
  | (typeof STREAM_KEYS)[keyof typeof STREAM_KEYS];

export class UnscriptedKeyError extends Error {
  constructor(readonly key: string) {
    super(`No script entry for key "${key}"`);
    this.name = "UnscriptedKeyError";
  }
}

export interface ScriptedOutcome {
  /** Holds until this settles, BEFORE any delay. Raced against the request's signal. */
  readonly until?: Promise<unknown>;
  readonly delayMs?: number;
  readonly fail?: FailureKind;
  /**
   * Streams only: fail after this many deltas have reached the consumer, instead of before
   * the first. This is the mid-stream kill the plan asks for on day one — it is the case
   * that must NOT be retried, and no other control here can produce it, because `fail`
   * alone always lands before any output.
   */
  readonly failAfterDeltas?: number;
}

/** Outcomes per key, consumed in arrival order; the last entry repeats forever. */
export type Script = Partial<Readonly<Record<ScriptKey, readonly ScriptedOutcome[]>>>;

export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

export interface ScriptedCall {
  readonly key: ScriptKey;
  readonly attempt: number;
  readonly startSeq: number;
  readonly endSeq: number;
  readonly outcome: "answered" | "failed";
  readonly failure?: FailureKind;
}

export interface ScriptedOptions {
  script?: Script;
  inner?: LlmProvider;
  sleep?: Sleep;
  /** Throws once a key's script is exhausted instead of repeating its last outcome. */
  strict?: boolean;
}

export interface Gate {
  readonly promise: Promise<void>;
  readonly open: () => void;
}

/** A promise a test opens by hand, so ordering is controlled instead of timed. */
export function gate(): Gate {
  let open = (): void => {};
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

/** Causes shaped so the REAL `classifyFailure` maps each one back to its kind. */
const CAUSES: Record<Exclude<FailureKind, "invalid_output">, () => unknown> = {
  rate_limited: () => ({ status: 429 }),
  overloaded: () => ({ status: 529 }),
  upstream_5xx: () => ({ status: 500 }),
  timeout: () => Object.assign(new Error("scripted timeout"), { name: "TimeoutError" }),
  transport: () => Object.assign(new Error("scripted transport"), { name: "APIConnectionError" }),
  permanent: () => ({ status: 400 }),
};

/**
 * Builds an error the existing classifier maps back to `kind`, so an injected failure is
 * round-trip verified against the real policy rather than being a bare throw a test then
 * has to take on trust.
 */
export function failureFor(kind: FailureKind, provider: string): LlmError {
  if (kind === "invalid_output") {
    return new InvalidModelOutputError(provider, "scripted invalid output");
  }
  return new UpstreamError(provider, `scripted ${kind}`, CAUSES[kind]());
}

const realSleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason instanceof Error ? signal.reason : new Error("aborted"));
      },
      { once: true },
    );
  });

const rejectOnAbort = (signal?: AbortSignal): Promise<never> =>
  new Promise((_resolve, reject) => {
    if (signal === undefined) return;
    signal.addEventListener("abort", () => reject(failureFor("timeout", "scripted")), {
      once: true,
    });
  });

/**
 * A provider double that controls WHEN a call settles and WHETHER it fails, and records
 * the order it happened in. Everything else is delegated to `inner` (a FakeLlmProvider by
 * default), including `name`, so a retry log line names the vendor and not this decorator.
 */
export class ScriptedLlmProvider implements LlmProvider {
  readonly timeline: ScriptedCall[] = [];
  private readonly inner: LlmProvider;
  private readonly sleep: Sleep;
  private readonly consumed = new Map<ScriptKey, number>();
  /** One counter for starts and settles, so the timeline is totally ordered. Never a clock. */
  private seq = 0;

  constructor(private readonly options: ScriptedOptions = {}) {
    this.inner = options.inner ?? new FakeLlmProvider();
    this.sleep = options.sleep ?? realSleep;
  }

  get name(): string {
    return this.inner.name;
  }

  isAvailable(): boolean {
    return this.inner.isAvailable();
  }

  async generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    await this.run(TEXT_KEY, request.signal);
    return this.inner.generateText(request, observe);
  }

  async generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    await this.run(this.keyFor(request.schemaName), request.signal);
    return this.inner.generateStructured(request, observe);
  }

  /**
   * The scripted controls apply before the first delta, exactly where a stream is still
   * retryable. `failAfterDeltas` is the one that applies later, and it is deliberately the
   * only way to produce a mid-stream kill.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    const { failAfterDeltas: failAfter } = await this.run(
      STREAM_KEYS[request.tier],
      request.signal,
    );
    let delivered = 0;
    for await (const delta of this.inner.stream(request, observe)) {
      if (failAfter !== undefined && delivered >= failAfter) {
        throw failureFor("upstream_5xx", this.inner.name);
      }
      delivered += 1;
      yield delta;
    }
  }

  /** Never falls through to a default: an unknown schema name is a broken test, loudly. */
  private keyFor(schemaName: string): ScriptKey {
    const known: readonly ScriptKey[] = [
      TEXT_KEY,
      "moderation_verdict",
      "lesson_opener",
      "lesson_step_retry",
      "lesson_reduced_plan",
      "lesson_plan",
      "teacher_answer",
    ];
    const key = known.find((candidate) => candidate === schemaName);
    if (key === undefined) throw new UnscriptedKeyError(schemaName);
    return key;
  }

  /** Returns the outcome it consumed, so a streaming caller reads `failAfterDeltas` from the
   * same entry rather than consuming a second one by peeking. */
  private async run(key: ScriptKey, signal?: AbortSignal): Promise<ScriptedOutcome> {
    const outcome = this.next(key);
    const attempt = this.consumed.get(key) ?? 1;
    const startSeq = (this.seq += 1);
    try {
      if (outcome.until !== undefined) {
        // Raced, or an abandoned lesson leaves this pending for the whole test file and
        // vitest reports an unhandled rejection somewhere unrelated later.
        await Promise.race([outcome.until, rejectOnAbort(signal)]);
      }
      if (outcome.delayMs !== undefined) await this.sleep(outcome.delayMs, signal);
      if (outcome.fail !== undefined) throw failureFor(outcome.fail, this.inner.name);
      this.timeline.push({
        key,
        attempt,
        startSeq,
        endSeq: (this.seq += 1),
        outcome: "answered",
      });
      return outcome;
    } catch (error) {
      this.timeline.push({
        key,
        attempt,
        startSeq,
        endSeq: (this.seq += 1),
        outcome: "failed",
        ...(outcome.fail === undefined ? {} : { failure: outcome.fail }),
      });
      throw error;
    }
  }

  private next(key: ScriptKey): ScriptedOutcome {
    const entries = this.options.script?.[key];
    if (entries === undefined || entries.length === 0) {
      if (this.options.strict === true) throw new UnscriptedKeyError(key);
      return {};
    }
    const used = this.consumed.get(key) ?? 0;
    this.consumed.set(key, used + 1);
    if (used >= entries.length && this.options.strict === true) {
      throw new UnscriptedKeyError(`${key} (exhausted after ${entries.length})`);
    }
    return entries[Math.min(used, entries.length - 1)] ?? {};
  }
}
