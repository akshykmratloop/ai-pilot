import type {
  LlmProvider,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "./base";
import { LlmError } from "./errors";

/**
 * A ceiling on upstream calls. Calls only — there is deliberately no money here and no
 * token ceiling. This repo has no price table and no per-model rate, and inventing one
 * would be both a hardcoded limit and a number nobody could keep current. A call count is
 * the one figure this process can know exactly.
 */
export interface BudgetLimits {
  maxCalls: number;
}

/** What was spent when the ceiling stopped the run. Travels on the error, not on the class. */
export interface BudgetLedger {
  calls: number;
  maxCalls: number;
}

/**
 * Thrown instead of dispatching, once the ceiling is reached.
 *
 * It extends `LlmError` on purpose, which buys two behaviours for free and both are
 * asserted by test: `classifyFailure` returns `permanent`, so the retry policy will not
 * grind against a ceiling it can never get past, and `errorCodeFor` folds it to the
 * `upstream_error` the client already understands.
 */
export class BudgetExceededError extends LlmError {
  constructor(
    provider: string,
    readonly ledger: BudgetLedger,
  ) {
    super(
      "budget_exceeded",
      provider,
      `Budget ceiling reached: ${ledger.calls} of ${ledger.maxCalls} calls already spent.`,
    );
  }
}

/**
 * Stops a live run from spending past a ceiling. Charged BEFORE dispatch and never
 * refunded, because a call that failed upstream was still a request somebody paid for.
 * One ledger covers both methods: a budget split per method would let a run spend twice.
 */
export class BudgetGuardProvider implements LlmProvider {
  private spent = 0;

  constructor(
    private readonly inner: LlmProvider,
    private readonly limits: BudgetLimits,
  ) {}

  get name(): string {
    return this.inner.name;
  }

  isAvailable(): boolean {
    return this.inner.isAvailable();
  }

  generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    // First statement, before the charge: a provider with no credentials rejects before
    // any network, so charging it would burn the ceiling on calls that spend nothing and
    // then report a budget problem to an operator whose actual problem is a missing key.
    if (!this.inner.isAvailable()) return this.inner.generateText(request, observe);
    const stop = this.charge();
    return stop ? Promise.reject(stop) : this.inner.generateText(request, observe);
  }

  generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    if (!this.inner.isAvailable()) return this.inner.generateStructured(request, observe);
    const stop = this.charge();
    return stop ? Promise.reject(stop) : this.inner.generateStructured(request, observe);
  }

  /**
   * Charged once, when the stream is asked for: the ceiling counts round trips, and a stream
   * is one. The refusal surfaces on the first `next()` because this returns an iterable, not
   * a promise — a synchronous throw would reach a different catch from the rejections above.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    if (this.inner.isAvailable()) {
      const stop = this.charge();
      if (stop) throw stop;
    }
    yield* this.inner.stream(request, observe);
  }

  /**
   * Returns the refusal rather than throwing it, so a method typed `Promise<T>` always
   * rejects instead of throwing synchronously at its call site — the same shape
   * `UnavailableLlmProvider` uses, and what `.catch()` on an un-awaited call expects.
   */
  private charge(): BudgetExceededError | null {
    if (this.spent >= this.limits.maxCalls) {
      return new BudgetExceededError(this.inner.name, {
        calls: this.spent,
        maxCalls: this.limits.maxCalls,
      });
    }
    this.spent += 1;
    return null;
  }
}

/**
 * Unarmed is identity: with no limits the guard is not built at all, so a run without a
 * budget is not a run with a guard that happens to allow everything.
 */
export function withBudgetGuard(inner: LlmProvider, limits?: BudgetLimits): LlmProvider {
  return limits ? new BudgetGuardProvider(inner, limits) : inner;
}
